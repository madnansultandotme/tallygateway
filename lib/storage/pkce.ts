/**
 * PKCE (Proof Key for Code Exchange) utilities
 * Required for secure OAuth 2.1 authorization code flow
 */

import { randomBytes, createHash } from 'crypto';

/**
 * Generate a cryptographically secure code verifier
 * Length: 43-128 characters (unreserved characters only)
 */
export function generateCodeVerifier(): string {
  // Generate 32 random bytes and encode as base64url
  return base64UrlEncode(randomBytes(32));
}

/**
 * Generate code challenge from verifier using S256 method
 * challenge = BASE64URL(SHA256(verifier))
 */
export function generateCodeChallenge(verifier: string): string {
  const hash = createHash('sha256').update(verifier).digest();
  return base64UrlEncode(hash);
}

/**
 * Base64 URL encode (without padding)
 * Converts standard base64 to URL-safe base64
 */
function base64UrlEncode(buffer: Buffer): string {
  return buffer
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=/g, '');
}

/**
 * PKCE parameters for OAuth flow
 */
export interface PKCEParams {
  codeVerifier: string;
  codeChallenge: string;
  codeChallengeMethod: 'S256';
}

/**
 * Generate complete PKCE parameters
 */
export function generatePKCE(): PKCEParams {
  const codeVerifier = generateCodeVerifier();
  const codeChallenge = generateCodeChallenge(codeVerifier);
  
  return {
    codeVerifier,
    codeChallenge,
    codeChallengeMethod: 'S256',
  };
}
