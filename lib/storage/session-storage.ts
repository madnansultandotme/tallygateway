/**
 * Session storage for OAuth state
 * Stores temporary OAuth state and code verifiers during the flow
 */

import { promises as fs } from 'fs';
import { join } from 'path';

const DATA_DIR = join(process.cwd(), 'data');
const SESSION_DIR = join(DATA_DIR, 'sessions');

/**
 * OAuth session data
 */
export interface OAuthSession {
  state: string;
  codeVerifier: string;
  clientId: string;
  clientSecret: string;
  createdAt: number;
  expiresAt: number;
  // OAuth server metadata
  tokenEndpoint?: string;
  mcpEndpoint?: string;
}

/**
 * Ensure session directory exists
 */
async function ensureSessionDir(): Promise<void> {
  try {
    await fs.mkdir(SESSION_DIR, { recursive: true });
  } catch (error) {
    console.error('Error creating session directory:', error);
  }
}

/**
 * Save OAuth session
 */
export async function saveOAuthSession(session: OAuthSession): Promise<void> {
  try {
    await ensureSessionDir();
    const sessionFile = join(SESSION_DIR, `${session.state}.json`);
    await fs.writeFile(sessionFile, JSON.stringify(session, null, 2), 'utf-8');
  } catch (error) {
    console.error('Error saving OAuth session:', error);
    throw new Error('Failed to save OAuth session');
  }
}

/**
 * Load OAuth session by state
 */
export async function loadOAuthSession(state: string): Promise<OAuthSession | null> {
  try {
    const sessionFile = join(SESSION_DIR, `${state}.json`);
    const data = await fs.readFile(sessionFile, 'utf-8');
    const session: OAuthSession = JSON.parse(data);
    
    // Check if session is expired (30 minutes)
    if (session.expiresAt < Date.now()) {
      await deleteOAuthSession(state);
      return null;
    }
    
    return session;
  } catch (error: any) {
    if (error.code === 'ENOENT') {
      return null;
    }
    console.error('Error loading OAuth session:', error);
    return null;
  }
}

/**
 * Delete OAuth session
 */
export async function deleteOAuthSession(state: string): Promise<void> {
  try {
    const sessionFile = join(SESSION_DIR, `${state}.json`);
    await fs.unlink(sessionFile);
  } catch (error: any) {
    // Ignore if file doesn't exist
    if (error.code !== 'ENOENT') {
      console.error('Error deleting OAuth session:', error);
    }
  }
}

/**
 * Clean up expired sessions (should be run periodically)
 */
export async function cleanupExpiredSessions(): Promise<void> {
  try {
    await ensureSessionDir();
    const files = await fs.readdir(SESSION_DIR);
    const now = Date.now();
    
    for (const file of files) {
      if (!file.endsWith('.json')) continue;
      
      try {
        const sessionFile = join(SESSION_DIR, file);
        const data = await fs.readFile(sessionFile, 'utf-8');
        const session: OAuthSession = JSON.parse(data);
        
        if (session.expiresAt < now) {
          await fs.unlink(sessionFile);
        }
      } catch (error) {
        // Skip corrupted files
        console.error(`Error processing session file ${file}:`, error);
      }
    }
  } catch (error) {
    console.error('Error cleaning up expired sessions:', error);
  }
}
