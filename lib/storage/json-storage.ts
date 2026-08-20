/**
 * JSON file storage layer for the Tally MCP Gateway
 * Handles reading/writing connections, auth tokens, capabilities, and logs
 */

import { promises as fs } from 'fs';
import { join } from 'path';
import { Connection, OAuthToken, Tool, LogEntry } from '../mcp/types';
import { encrypt, decrypt, EncryptedData } from './crypto';

const DATA_DIR = join(process.cwd(), 'data');
const CONNECTIONS_FILE = join(DATA_DIR, 'connections.json');
const AUTH_DIR = join(DATA_DIR, 'auth');
const CAPABILITIES_DIR = join(DATA_DIR, 'capabilities');
const LOGS_FILE = join(DATA_DIR, 'logs', 'requests.jsonl');

/**
 * Ensure data directories exist
 */
async function ensureDirectories(): Promise<void> {
  try {
    await fs.mkdir(DATA_DIR, { recursive: true });
    await fs.mkdir(AUTH_DIR, { recursive: true });
    await fs.mkdir(CAPABILITIES_DIR, { recursive: true });
    await fs.mkdir(join(DATA_DIR, 'logs'), { recursive: true });
  } catch (error) {
    console.error('Error creating directories:', error);
    throw error;
  }
}

/**
 * Load all connections from connections.json
 */
export async function loadConnections(): Promise<Connection[]> {
  try {
    await ensureDirectories();
    
    try {
      const data = await fs.readFile(CONNECTIONS_FILE, 'utf-8');
      return JSON.parse(data) as Connection[];
    } catch (error: any) {
      // If file doesn't exist, return empty array
      if (error.code === 'ENOENT') {
        return [];
      }
      throw error;
    }
  } catch (error) {
    console.error('Error loading connections:', error);
    throw new Error(`Failed to load connections: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
}

/**
 * Save connections to connections.json
 */
export async function saveConnections(connections: Connection[]): Promise<void> {
  try {
    await ensureDirectories();
    const data = JSON.stringify(connections, null, 2);
    await fs.writeFile(CONNECTIONS_FILE, data, 'utf-8');
  } catch (error) {
    console.error('Error saving connections:', error);
    throw new Error(`Failed to save connections: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
}

/**
 * Auth data structure with OAuth credentials
 */
interface AuthData {
  clientId: string;
  clientSecret: string;
  token: OAuthToken;
}

/**
 * Load encrypted auth token for a connection
 */
export async function loadAuthToken(connectionId: string): Promise<OAuthToken | null> {
  try {
    const authFile = join(AUTH_DIR, `${connectionId}.json`);
    
    try {
      const data = await fs.readFile(authFile, 'utf-8');
      const encryptedData: EncryptedData = JSON.parse(data);
      const authData = decrypt<AuthData>(encryptedData);
      return authData.token;
    } catch (error: any) {
      if (error.code === 'ENOENT') {
        return null;
      }
      throw error;
    }
  } catch (error) {
    console.error(`Error loading auth token for ${connectionId}:`, error);
    throw new Error(`Failed to load auth token: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
}

/**
 * Load full auth data (credentials + token) for a connection
 */
export async function loadAuthData(connectionId: string): Promise<AuthData | null> {
  try {
    const authFile = join(AUTH_DIR, `${connectionId}.json`);
    
    try {
      const data = await fs.readFile(authFile, 'utf-8');
      const encryptedData: EncryptedData = JSON.parse(data);
      return decrypt<AuthData>(encryptedData);
    } catch (error: any) {
      if (error.code === 'ENOENT') {
        return null;
      }
      throw error;
    }
  } catch (error) {
    console.error(`Error loading auth data for ${connectionId}:`, error);
    throw new Error(`Failed to load auth data: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
}

/**
 * Save encrypted auth token for a connection
 */
export async function saveAuthToken(
  connectionId: string,
  token: OAuthToken,
  clientId: string,
  clientSecret: string
): Promise<void> {
  try {
    await ensureDirectories();
    const authFile = join(AUTH_DIR, `${connectionId}.json`);
    const authData: AuthData = {
      clientId,
      clientSecret,
      token,
    };
    const encryptedData = encrypt(authData);
    const data = JSON.stringify(encryptedData, null, 2);
    await fs.writeFile(authFile, data, 'utf-8');
  } catch (error) {
    console.error(`Error saving auth token for ${connectionId}:`, error);
    throw new Error(`Failed to save auth token: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
}

/**
 * Delete auth token for a connection
 */
export async function deleteAuthToken(connectionId: string): Promise<void> {
  try {
    const authFile = join(AUTH_DIR, `${connectionId}.json`);
    await fs.unlink(authFile);
  } catch (error: any) {
    // Ignore if file doesn't exist
    if (error.code !== 'ENOENT') {
      console.error(`Error deleting auth token for ${connectionId}:`, error);
      throw new Error(`Failed to delete auth token: ${error.message}`);
    }
  }
}

/**
 * Capabilities cache structure
 */
interface CapabilitiesCache {
  connectionId: string;
  tools: Tool[];
  cachedAt: string;
}

/**
 * Load cached capabilities (tools) for a connection
 */
export async function loadCapabilities(connectionId: string): Promise<Tool[] | null> {
  try {
    const capFile = join(CAPABILITIES_DIR, `${connectionId}.json`);
    
    try {
      const data = await fs.readFile(capFile, 'utf-8');
      const cache: CapabilitiesCache = JSON.parse(data);
      return cache.tools;
    } catch (error: any) {
      if (error.code === 'ENOENT') {
        return null;
      }
      throw error;
    }
  } catch (error) {
    console.error(`Error loading capabilities for ${connectionId}:`, error);
    throw new Error(`Failed to load capabilities: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
}

/**
 * Save capabilities (tools) for a connection
 */
export async function saveCapabilities(connectionId: string, tools: Tool[]): Promise<void> {
  try {
    await ensureDirectories();
    const capFile = join(CAPABILITIES_DIR, `${connectionId}.json`);
    const cache: CapabilitiesCache = {
      connectionId,
      tools,
      cachedAt: new Date().toISOString(),
    };
    const data = JSON.stringify(cache, null, 2);
    await fs.writeFile(capFile, data, 'utf-8');
  } catch (error) {
    console.error(`Error saving capabilities for ${connectionId}:`, error);
    throw new Error(`Failed to save capabilities: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
}

/**
 * Delete capabilities for a connection
 */
export async function deleteCapabilities(connectionId: string): Promise<void> {
  try {
    const capFile = join(CAPABILITIES_DIR, `${connectionId}.json`);
    await fs.unlink(capFile);
  } catch (error: any) {
    // Ignore if file doesn't exist
    if (error.code !== 'ENOENT') {
      console.error(`Error deleting capabilities for ${connectionId}:`, error);
      throw new Error(`Failed to delete capabilities: ${error.message}`);
    }
  }
}

/**
 * Append a log entry to the requests log (JSON Lines format)
 */
export async function appendLog(logEntry: LogEntry): Promise<void> {
  try {
    await ensureDirectories();
    const logLine = JSON.stringify(logEntry) + '\n';
    await fs.appendFile(LOGS_FILE, logLine, 'utf-8');
  } catch (error) {
    console.error('Error appending log:', error);
    // Don't throw - logging failures shouldn't break the app
  }
}

/**
 * Read recent log entries (last N lines)
 */
export async function readLogs(maxLines: number = 100): Promise<LogEntry[]> {
  try {
    try {
      const data = await fs.readFile(LOGS_FILE, 'utf-8');
      const lines = data.trim().split('\n').filter(line => line.length > 0);
      const recentLines = lines.slice(-maxLines);
      return recentLines.map(line => JSON.parse(line) as LogEntry);
    } catch (error: any) {
      if (error.code === 'ENOENT') {
        return [];
      }
      throw error;
    }
  } catch (error) {
    console.error('Error reading logs:', error);
    return [];
  }
}

/**
 * Clear all logs
 */
export async function clearLogs(): Promise<void> {
  try {
    await fs.writeFile(LOGS_FILE, '', 'utf-8');
  } catch (error) {
    console.error('Error clearing logs:', error);
    throw new Error(`Failed to clear logs: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
}

/**
 * Get log file size in bytes
 */
export async function getLogFileSize(): Promise<number> {
  try {
    const stats = await fs.stat(LOGS_FILE);
    return stats.size;
  } catch (error: any) {
    if (error.code === 'ENOENT') {
      return 0;
    }
    throw error;
  }
}

/**
 * Rotate logs if file exceeds max size (10MB)
 */
export async function rotateLogsIfNeeded(maxSize: number = 10 * 1024 * 1024): Promise<void> {
  try {
    const size = await getLogFileSize();
    
    if (size > maxSize) {
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const archiveFile = join(DATA_DIR, 'logs', `requests-${timestamp}.jsonl`);
      await fs.rename(LOGS_FILE, archiveFile);
      await fs.writeFile(LOGS_FILE, '', 'utf-8');
      console.log(`Rotated logs to ${archiveFile}`);
    }
  } catch (error) {
    console.error('Error rotating logs:', error);
    // Don't throw - log rotation failures shouldn't break the app
  }
}
