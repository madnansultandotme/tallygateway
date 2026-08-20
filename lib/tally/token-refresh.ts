/**
 * Token refresh utilities for Tally OAuth
 * Handles refreshing access tokens using the refresh token and stored credentials
 */

import { OAuthToken } from '../mcp/types';
import { loadAuthData, saveAuthToken, appendLog } from '../storage/json-storage';

/**
 * Refresh an OAuth token using the refresh token
 * Uses the stored client credentials for the connection
 */
export async function refreshOAuthToken(
  connectionId: string
): Promise<OAuthToken> {
  const startTime = Date.now();
  
  try {
    // Load auth data (includes credentials and current token)
    const authData = await loadAuthData(connectionId);
    
    if (!authData) {
      const error = `No auth data found for connection ${connectionId}`;
      
      await appendLog({
        timestamp: new Date().toISOString(),
        connectionId,
        toolName: 'token_refresh',
        duration: Date.now() - startTime,
        success: false,
        error,
      });
      
      throw new Error(error);
    }

    if (!authData.token.refreshToken) {
      const error = 'No refresh token available';
      
      await appendLog({
        timestamp: new Date().toISOString(),
        connectionId,
        toolName: 'token_refresh',
        duration: Date.now() - startTime,
        success: false,
        error,
      });
      
      throw new Error(error);
    }

    // Get token URL from environment
    const tokenUrl = process.env.TALLY_MCP_TOKEN_URL || 'https://tally.so/oauth/token';

    console.log(`[Token Refresh] Refreshing token for connection ${connectionId}`);

    // Request new access token using refresh token
    const response = await fetch(tokenUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        grant_type: 'refresh_token',
        refresh_token: authData.token.refreshToken,
        client_id: authData.clientId,
        client_secret: authData.clientSecret,
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      const error = `Token refresh failed: ${response.statusText} - ${errorText}`;
      
      await appendLog({
        timestamp: new Date().toISOString(),
        connectionId,
        toolName: 'token_refresh',
        duration: Date.now() - startTime,
        success: false,
        error,
        response: {
          status: response.status,
          body: errorText,
        },
      });
      
      throw new Error(error);
    }

    const tokenData = await response.json();

    // Create new token object
    const newToken: OAuthToken = {
      accessToken: tokenData.access_token,
      refreshToken: tokenData.refresh_token || authData.token.refreshToken, // Keep old refresh token if new one not provided
      expiresAt: tokenData.expires_in
        ? Date.now() + tokenData.expires_in * 1000
        : undefined,
      tokenType: tokenData.token_type || 'Bearer',
      scope: tokenData.scope || authData.token.scope,
    };

    // Save the new token (with same credentials)
    await saveAuthToken(
      connectionId,
      newToken,
      authData.clientId,
      authData.clientSecret
    );

    console.log(`[Token Refresh] Successfully refreshed token for connection ${connectionId}`);

    // Log successful refresh
    await appendLog({
      timestamp: new Date().toISOString(),
      connectionId,
      toolName: 'token_refresh',
      duration: Date.now() - startTime,
      success: true,
      response: {
        hasAccessToken: !!newToken.accessToken,
        hasRefreshToken: !!newToken.refreshToken,
        expiresAt: newToken.expiresAt,
        tokenType: newToken.tokenType,
      },
    });

    return newToken;

  } catch (error) {
    console.error(`[Token Refresh] Failed to refresh token for ${connectionId}:`, error);
    throw error;
  }
}

/**
 * Check if a token needs refresh (expired or expiring within 5 minutes)
 */
export function isTokenExpiring(token: OAuthToken): boolean {
  if (!token.expiresAt) {
    return false;
  }
  
  const expiresAt = token.expiresAt;
  const now = Date.now();
  const fiveMinutes = 5 * 60 * 1000;
  
  return expiresAt < (now + fiveMinutes);
}

/**
 * Ensure token is valid, refresh if needed
 */
export async function ensureValidToken(
  connectionId: string
): Promise<OAuthToken> {
  const authData = await loadAuthData(connectionId);
  
  if (!authData) {
    throw new Error(`No auth data found for connection ${connectionId}`);
  }

  // Check if token needs refresh
  if (isTokenExpiring(authData.token)) {
    console.log(`[Token Refresh] Token expiring soon for ${connectionId}, refreshing...`);
    return await refreshOAuthToken(connectionId);
  }

  return authData.token;
}
