import { NextRequest, NextResponse } from 'next/server';
import { v4 as uuidv4 } from 'uuid';
import { randomBytes } from 'crypto';
import { connectionManager } from '@/lib/mcp/connection-manager';
import { generatePKCE } from '@/lib/storage/pkce';
import { saveOAuthSession, OAuthSession } from '@/lib/storage/session-storage';
import { appendLog } from '@/lib/storage/json-storage';

/**
 * GET /api/connections
 * List all connections
 */
export async function GET() {
  try {
    // Initialize manager if needed
    await connectionManager.initialize();
    
    const connections = await connectionManager.getConnections();
    const stats = await connectionManager.getStats();

    return NextResponse.json({
      success: true,
      connections,
      stats,
    });
  } catch (error) {
    return NextResponse.json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to load connections',
    }, { status: 500 });
  }
}

/**
 * POST /api/connections
 * Initiate connection to an MCP server
 * 
 * Standard MCP connection flow:
 * 1. User provides MCP server URL
 * 2. Gateway attempts to connect
 * 3. If auth required, returns authorization URL
 * 4. User completes OAuth flow
 * 5. Connection established
 */
export async function POST(request: NextRequest) {
  const startTime = Date.now();
  
  try {
    const body = await request.json();
    const { name, provider, mcpEndpoint } = body;

    // Validate input
    if (!mcpEndpoint) {
      return NextResponse.json({
        success: false,
        error: 'MCP endpoint URL is required',
      }, { status: 400 });
    }

    // Validate URL format
    try {
      new URL(mcpEndpoint);
    } catch {
      return NextResponse.json({
        success: false,
        error: 'Invalid MCP endpoint URL',
      }, { status: 400 });
    }

    // Generate temporary connection ID
    const connectionId = `conn_${uuidv4().replace(/-/g, '').substring(0, 12)}`;

    console.log(`[Connection] Attempting to connect to ${mcpEndpoint}...`);

    await appendLog({
      timestamp: new Date().toISOString(),
      connectionId,
      toolName: 'connection_attempt',
      duration: 0,
      success: false,
      request: {
        name,
        provider: provider || 'tally',
        mcpEndpoint,
      },
    });

    // Step 1: Parse the MCP endpoint URL to extract base URL and path
    const mcpUrl = new URL(mcpEndpoint);
    const baseUrl = mcpUrl.origin;
    const mcpPath = mcpUrl.pathname.replace(/^\//, '');
    
    // Step 2: Discover OAuth protected resource metadata
    // Format: https://api.tally.so/.well-known/oauth-protected-resource/mcp
    const resourceMetadataUrl = `${baseUrl}/.well-known/oauth-protected-resource/${mcpPath}`;
    
    console.log(`[Connection] Checking for OAuth metadata at ${resourceMetadataUrl}`);
    
    let oauthMetadata: any = null;
    let authServerMetadata: any = null;
    
    try {
      const metadataResponse = await fetch(resourceMetadataUrl, {
        method: 'GET',
        headers: {
          'Accept': 'application/json',
        },
      });
      
      if (metadataResponse.ok) {
        oauthMetadata = await metadataResponse.json();
        
        console.log('[Connection] OAuth metadata retrieved:', oauthMetadata);
        
        await appendLog({
          timestamp: new Date().toISOString(),
          connectionId,
          toolName: 'oauth_metadata_discovery',
          duration: Date.now() - startTime,
          success: true,
          response: oauthMetadata,
        });
        
        // Step 3: Fetch authorization server metadata
        if (oauthMetadata.authorization_servers && oauthMetadata.authorization_servers.length > 0) {
          const authServerUrl = oauthMetadata.authorization_servers[0];
          // Extract path from auth server URL (e.g., "https://api.tally.so/mcp" -> "mcp")
          const authServerPath = new URL(authServerUrl).pathname.replace(/^\//, '');
          // Format: https://api.tally.so/.well-known/oauth-authorization-server/mcp
          const authServerMetadataUrl = `${baseUrl}/.well-known/oauth-authorization-server/${authServerPath}`;
          
          console.log(`[Connection] Fetching auth server metadata from ${authServerMetadataUrl}`);
          
          const authMetadataResponse = await fetch(authServerMetadataUrl);
          
          if (authMetadataResponse.ok) {
            authServerMetadata = await authMetadataResponse.json();
            
            console.log('[Connection] Auth server metadata retrieved:', authServerMetadata);
            
            await appendLog({
              timestamp: new Date().toISOString(),
              connectionId,
              toolName: 'auth_server_metadata_discovery',
              duration: Date.now() - startTime,
              success: true,
              response: authServerMetadata,
            });
          }
        }
      }
    } catch (metadataError) {
      console.log('[Connection] OAuth metadata not available:', metadataError);
      
      await appendLog({
        timestamp: new Date().toISOString(),
        connectionId,
        toolName: 'oauth_metadata_discovery',
        duration: Date.now() - startTime,
        success: false,
        error: metadataError instanceof Error ? metadataError.message : String(metadataError),
      });
    }
    
    // Step 4: If OAuth is required, register client dynamically and initiate OAuth flow
    if (oauthMetadata && authServerMetadata && authServerMetadata.authorization_endpoint) {
      console.log('[Connection] OAuth required, starting OAuth flow...');

      // Generate initial credentials
      let clientId = uuidv4();
      let clientSecret = randomBytes(32).toString('hex');
      const state = randomBytes(16).toString('hex');
      const pkce = generatePKCE();
      const redirectUri = `${process.env.NEXT_PUBLIC_APP_URL}/api/tally/oauth/callback`;

      // Step 4a: Register the OAuth client if registration endpoint is available
      if (authServerMetadata.registration_endpoint) {
        try {
          console.log(`[Connection] Registering OAuth client at ${authServerMetadata.registration_endpoint}`);
          
          const registrationResponse = await fetch(authServerMetadata.registration_endpoint, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              client_name: name || 'MCP Gateway',
              redirect_uris: [redirectUri],
              grant_types: ['authorization_code', 'refresh_token'],
              response_types: ['code'],
              scope: 'mcp',
              token_endpoint_auth_method: 'client_secret_post',
            }),
          });

          if (registrationResponse.ok) {
            const registrationData = await registrationResponse.json();
            console.log('[Connection] OAuth client registered successfully:', registrationData);
            
            // Use the client_id and client_secret returned by the server
            clientId = registrationData.client_id;
            clientSecret = registrationData.client_secret;
            
            await appendLog({
              timestamp: new Date().toISOString(),
              connectionId,
              toolName: 'oauth_client_registration',
              duration: Date.now() - startTime,
              success: true,
              response: registrationData,
            });
          } else {
            const errorText = await registrationResponse.text();
            console.error('[Connection] Failed to register OAuth client:', errorText);
            
            await appendLog({
              timestamp: new Date().toISOString(),
              connectionId,
              toolName: 'oauth_client_registration',
              duration: Date.now() - startTime,
              success: false,
              error: errorText,
            });
            
            // If registration fails, we can't proceed
            return NextResponse.json({
              success: false,
              error: 'Failed to register OAuth client with the server',
            }, { status: 500 });
          }
        } catch (registrationError) {
          console.error('[Connection] Error registering OAuth client:', registrationError);
          
          await appendLog({
            timestamp: new Date().toISOString(),
            connectionId,
            toolName: 'oauth_client_registration',
            duration: Date.now() - startTime,
            success: false,
            error: registrationError instanceof Error ? registrationError.message : String(registrationError),
          });
          
          // If registration fails, we can't proceed
          return NextResponse.json({
            success: false,
            error: 'Failed to register OAuth client with the server',
          }, { status: 500 });
        }
      }

      // Save OAuth session with connection metadata
      const session: OAuthSession = {
        state,
        codeVerifier: pkce.codeVerifier,
        clientId,
        clientSecret,
        createdAt: Date.now(),
        expiresAt: Date.now() + 30 * 60 * 1000, // 30 minutes
        tokenEndpoint: authServerMetadata.token_endpoint,
        mcpEndpoint,
      };

      await saveOAuthSession(session);

      // Build authorization URL using discovered endpoints
      const authUrl = new URL(authServerMetadata.authorization_endpoint);
      authUrl.searchParams.set('client_id', clientId);
      authUrl.searchParams.set('redirect_uri', redirectUri);
      authUrl.searchParams.set('response_type', 'code');
      authUrl.searchParams.set('scope', oauthMetadata.scopes_supported?.join(' ') || 'mcp');
      authUrl.searchParams.set('state', state);
      authUrl.searchParams.set('code_challenge', pkce.codeChallenge);
      authUrl.searchParams.set('code_challenge_method', pkce.codeChallengeMethod);
      authUrl.searchParams.set('resource', mcpEndpoint);

      console.log('[Connection] OAuth URL generated:', {
        clientId,
        state,
        redirectUri,
        authorizationUrl: authUrl.toString(),
      });

      await appendLog({
        timestamp: new Date().toISOString(),
        connectionId,
        toolName: 'oauth_flow_initiated',
        duration: Date.now() - startTime,
        success: true,
        response: {
          requiresAuth: true,
          authorizationUrl: authUrl.toString(),
        },
      });

      return NextResponse.json({
        success: false,
        requiresAuth: true,
        authorizationUrl: authUrl.toString(),
        connectionId,
        provider: provider || 'mcp',
        message: 'Authentication required. Redirecting to OAuth flow...',
      });
    }

    // Step 5: No OAuth required - try direct connection
    console.log('[Connection] No OAuth required, attempting direct connection...');
    
    return NextResponse.json({
      success: false,
      error: 'Direct MCP connection not yet implemented. OAuth is required for this server.',
    }, { status: 501 });

  } catch (error) {
    console.error('[Connection] Error:', error);

    await appendLog({
      timestamp: new Date().toISOString(),
      connectionId: 'failed',
      toolName: 'connection_attempt',
      duration: Date.now() - startTime,
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    });

    return NextResponse.json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to initiate connection',
    }, { status: 500 });
  }
}
