import { NextRequest, NextResponse } from 'next/server';
import { v4 as uuidv4 } from 'uuid';
import { loadOAuthSession, deleteOAuthSession } from '@/lib/storage/session-storage';
import { saveCapabilities, appendLog } from '@/lib/storage/json-storage';
import { Connection, OAuthToken } from '@/lib/mcp/types';
import { connectionManager } from '@/lib/mcp/connection-manager';

/**
 * OAuth callback endpoint
 * 
 * Handles the OAuth callback from Tally, exchanges the authorization code
 * for access tokens using PKCE, and creates a new connection.
 */
export async function GET(request: NextRequest) {
  const startTime = Date.now();
  let connectionId: string | undefined;
  
  try {
    const searchParams = request.nextUrl.searchParams;
    const code = searchParams.get('code');
    const state = searchParams.get('state');
    const error = searchParams.get('error');
    const errorDescription = searchParams.get('error_description');

    // Log authorization callback
    await appendLog({
      timestamp: new Date().toISOString(),
      connectionId: 'pending',
      toolName: 'oauth_callback',
      duration: 0,
      success: false,
      request: {
        hasCode: !!code,
        hasState: !!state,
        error: error || undefined,
        errorDescription: errorDescription || undefined,
      },
    });

    // Check for OAuth errors
    if (error) {
      console.error('[OAuth Callback] Authorization error:', error, errorDescription);
      
      await appendLog({
        timestamp: new Date().toISOString(),
        connectionId: 'failed',
        toolName: 'oauth_callback',
        duration: Date.now() - startTime,
        success: false,
        error: `OAuth error: ${error} - ${errorDescription}`,
      });
      
      return NextResponse.redirect(
        `${process.env.NEXT_PUBLIC_APP_URL}/?error=${encodeURIComponent(error)}&error_description=${encodeURIComponent(errorDescription || '')}`
      );
    }

    // Validate required parameters
    if (!code || !state) {
      console.error('[OAuth Callback] Missing required parameters');
      
      await appendLog({
        timestamp: new Date().toISOString(),
        connectionId: 'failed',
        toolName: 'oauth_callback',
        duration: Date.now() - startTime,
        success: false,
        error: 'Missing code or state parameter',
      });
      
      return NextResponse.redirect(
        `${process.env.NEXT_PUBLIC_APP_URL}/?error=invalid_request&error_description=${encodeURIComponent('Missing code or state parameter')}`
      );
    }

    // Load and verify OAuth session
    const session = await loadOAuthSession(state);
    if (!session) {
      console.error('[OAuth Callback] Invalid or expired session');
      
      await appendLog({
        timestamp: new Date().toISOString(),
        connectionId: 'failed',
        toolName: 'oauth_callback',
        duration: Date.now() - startTime,
        success: false,
        error: 'Invalid or expired OAuth state',
      });
      
      return NextResponse.redirect(
        `${process.env.NEXT_PUBLIC_APP_URL}/?error=invalid_state&error_description=${encodeURIComponent('Invalid or expired OAuth state')}`
      );
    }

    // Get OAuth URLs from session (dynamically discovered during connection)
    const tokenUrl = session.tokenEndpoint || process.env.TALLY_MCP_TOKEN_URL || 'https://api.tally.so/oauth/token';
    const mcpEndpoint = session.mcpEndpoint || 'https://api.tally.so/mcp';
    const redirectUri = `${process.env.NEXT_PUBLIC_APP_URL}/api/tally/oauth/callback`;

    // Use credentials from session (dynamically generated)
    const { clientId, clientSecret } = session;

    console.log(`[OAuth Callback] Using credentials from session:`, {
      clientId,
      state,
      tokenUrl,
      mcpEndpoint,
    });

    // Exchange authorization code for tokens
    const tokenExchangeStart = Date.now();
    const tokenResponse = await fetch(tokenUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        code,
        redirect_uri: redirectUri,
        client_id: clientId,
        client_secret: clientSecret,
        code_verifier: session.codeVerifier,
      }),
    });

    if (!tokenResponse.ok) {
      const errorData = await tokenResponse.text();
      console.error('[OAuth Callback] Token exchange failed:', errorData);
      
      await appendLog({
        timestamp: new Date().toISOString(),
        connectionId: 'failed',
        toolName: 'oauth_token_exchange',
        duration: Date.now() - tokenExchangeStart,
        success: false,
        error: `Token exchange failed: ${tokenResponse.statusText}`,
        response: { status: tokenResponse.status, body: errorData },
      });
      
      throw new Error(`Token exchange failed: ${tokenResponse.statusText}`);
    }

    const tokenData = await tokenResponse.json();
    
    console.log('[OAuth Callback] Token exchange successful');
    
    await appendLog({
      timestamp: new Date().toISOString(),
      connectionId: 'pending',
      toolName: 'oauth_token_exchange',
      duration: Date.now() - tokenExchangeStart,
      success: true,
      response: {
        hasAccessToken: !!tokenData.access_token,
        hasRefreshToken: !!tokenData.refresh_token,
        expiresIn: tokenData.expires_in,
        tokenType: tokenData.token_type,
        scope: tokenData.scope,
      },
    });

    // Create OAuth token object
    const token: OAuthToken = {
      accessToken: tokenData.access_token,
      refreshToken: tokenData.refresh_token,
      expiresAt: tokenData.expires_in
        ? Date.now() + tokenData.expires_in * 1000
        : undefined,
      tokenType: tokenData.token_type || 'Bearer',
      scope: tokenData.scope || 'mcp',
    };

    // Generate unique connection ID
    connectionId = `conn_${uuidv4().replace(/-/g, '').substring(0, 12)}`;

    // Create connection record
    const connection: Connection = {
      id: connectionId,
      provider: 'tally',
      name: 'Tally Account',
      workspace: 'Tally Account',
      mcpEndpoint,
      status: 'connected',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    // Register connection with the connection manager
    // This will save the connection, auth token, and create an MCP client instance
    await connectionManager.createConnection(connection, token, clientId, clientSecret);

    console.log(`[OAuth Callback] Connection created and registered with connection manager:`, {
      connectionId,
    });

    // Now try to discover tools using the registered client
    let tools: any[] = [];
    
    try {
      const mcpConnectStart = Date.now();
      const client = connectionManager.getClient(connectionId);

      await client.connect();
      tools = await client.listTools();
      
      console.log(`[OAuth Callback] Connected to Tally MCP, discovered ${tools.length} tools`);
      
      await appendLog({
        timestamp: new Date().toISOString(),
        connectionId,
        toolName: 'mcp_connect',
        duration: Date.now() - mcpConnectStart,
        success: true,
        response: {
          toolCount: tools.length,
          tools: tools.map(t => t.name),
        },
      });

      // Save discovered tools as capabilities
      if (tools.length > 0) {
        await saveCapabilities(connectionId, tools);
      }
      
    } catch (error) {
      console.error('[OAuth Callback] Error connecting to Tally MCP:', error);
      
      await appendLog({
        timestamp: new Date().toISOString(),
        connectionId: connectionId || 'unknown',
        toolName: 'mcp_connect',
        duration: 0,
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error connecting to MCP',
      });
      
      // Continue anyway - connection is saved, tools can be discovered later
    }

    // Log successful connection creation
    await appendLog({
      timestamp: new Date().toISOString(),
      connectionId,
      toolName: 'oauth_callback',
      duration: Date.now() - startTime,
      success: true,
      response: {
        connectionId,
        toolCount: tools.length,
        credentialsStored: true,
      },
    });

    // Clean up OAuth session
    await deleteOAuthSession(state);

    // Redirect to dashboard with success message
    return NextResponse.redirect(
      `${process.env.NEXT_PUBLIC_APP_URL}/?success=connected&connection_id=${connectionId}`
    );

  } catch (error) {
    console.error('[OAuth Callback] Error:', error);
    
    // Log the error
    await appendLog({
      timestamp: new Date().toISOString(),
      connectionId: connectionId || 'failed',
      toolName: 'oauth_callback',
      duration: Date.now() - startTime,
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    
    return NextResponse.redirect(
      `${process.env.NEXT_PUBLIC_APP_URL}/?error=oauth_failed&error_description=${encodeURIComponent(error instanceof Error ? error.message : 'Unknown error')}`
    );
  }
}
