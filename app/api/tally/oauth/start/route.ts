import { NextRequest, NextResponse } from 'next/server';
import { randomBytes } from 'crypto';
import { v4 as uuidv4 } from 'uuid';
import { generatePKCE } from '@/lib/storage/pkce';
import { saveOAuthSession, OAuthSession } from '@/lib/storage/session-storage';
import { appendLog } from '@/lib/storage/json-storage';

/**
 * Start Tally OAuth flow with PKCE and dynamic credentials
 * 
 * This endpoint initiates the OAuth authorization code flow with PKCE.
 * It generates unique OAuth credentials for each connection, a state
 * parameter for CSRF protection, and PKCE parameters for secure code exchange.
 */
export async function GET(request: NextRequest) {
  const startTime = Date.now();
  
  try {
    // Get configuration from environment
    const oauthUrl = process.env.TALLY_MCP_OAUTH_URL || 'https://tally.so/oauth/authorize';
    const redirectUri = `${process.env.NEXT_PUBLIC_APP_URL}/api/tally/oauth/callback`;

    // Generate dynamic OAuth credentials for this connection
    const clientId = uuidv4();
    const clientSecret = randomBytes(32).toString('hex');

    // Generate OAuth state for CSRF protection
    const state = randomBytes(16).toString('hex');

    // Generate PKCE parameters
    const pkce = generatePKCE();

    // Save session with state, code verifier, and credentials
    const session: OAuthSession = {
      state,
      codeVerifier: pkce.codeVerifier,
      clientId,
      clientSecret,
      createdAt: Date.now(),
      expiresAt: Date.now() + 30 * 60 * 1000, // 30 minutes
    };

    await saveOAuthSession(session);

    // Build authorization URL with PKCE parameters
    const authUrl = new URL(oauthUrl);
    authUrl.searchParams.set('client_id', clientId);
    authUrl.searchParams.set('redirect_uri', redirectUri);
    authUrl.searchParams.set('response_type', 'code');
    authUrl.searchParams.set('scope', 'mcp');
    authUrl.searchParams.set('state', state);
    authUrl.searchParams.set('code_challenge', pkce.codeChallenge);
    authUrl.searchParams.set('code_challenge_method', pkce.codeChallengeMethod);
    authUrl.searchParams.set('resource', 'https://api.tally.so/');

    console.log(`[OAuth Start] Generated credentials for new connection:`, {
      clientId,
      state,
      redirectUri,
    });

    // Log OAuth start
    await appendLog({
      timestamp: new Date().toISOString(),
      connectionId: 'pending',
      toolName: 'oauth_start',
      duration: Date.now() - startTime,
      success: true,
      request: {
        clientId,
        state,
        redirectUri,
        scope: 'mcp',
        codeChallengeMethod: pkce.codeChallengeMethod,
      },
    });

    // Redirect to Tally OAuth authorization page
    return NextResponse.redirect(authUrl.toString());

  } catch (error) {
    console.error('[OAuth Start] Error starting OAuth flow:', error);
    
    // Log the error
    await appendLog({
      timestamp: new Date().toISOString(),
      connectionId: 'failed',
      toolName: 'oauth_start',
      duration: Date.now() - startTime,
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    
    return NextResponse.json({
      error: 'OAuth initialization failed',
      message: error instanceof Error ? error.message : 'Unknown error',
    }, { status: 500 });
  }
}
