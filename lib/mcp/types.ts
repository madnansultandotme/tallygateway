/**
 * Core TypeScript types for the Tally MCP Gateway
 */

/**
 * Connection status enum
 */
export type ConnectionStatus = 'connected' | 'auth_required' | 'disconnected' | 'error';

/**
 * Base connection configuration
 */
export interface Connection {
  id: string;
  provider: 'tally';
  name: string;
  workspace: string;
  mcpEndpoint: string;
  status: ConnectionStatus;
  createdAt: string;
  updatedAt: string;
}

/**
 * Tool definition from MCP
 */
export interface Tool {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
}

/**
 * Tool call request
 */
export interface ToolCallRequest {
  connection_id: string;
  tool: string;
  arguments: Record<string, unknown>;
}

/**
 * Tool call response
 */
export interface ToolCallResponse {
  content: Array<{
    type: 'text' | 'image' | 'resource';
    text?: string;
    data?: string;
    mimeType?: string;
  }>;
  isError?: boolean;
}

/**
 * Error codes for the gateway
 */
export enum ErrorCode {
  CONNECTION_NOT_FOUND = 'CONNECTION_NOT_FOUND',
  AUTH_REQUIRED = 'AUTH_REQUIRED',
  MCP_CONNECTION_FAILED = 'MCP_CONNECTION_FAILED',
  TOOL_NOT_FOUND = 'TOOL_NOT_FOUND',
  INVALID_ARGUMENTS = 'INVALID_ARGUMENTS',
  TIMEOUT = 'TIMEOUT',
  RATE_LIMIT = 'RATE_LIMIT',
  INTERNAL_ERROR = 'INTERNAL_ERROR',
}

/**
 * Gateway error
 */
export class GatewayError extends Error {
  constructor(
    public code: ErrorCode,
    message: string,
    public details?: Record<string, unknown>
  ) {
    super(message);
    this.name = 'GatewayError';
  }
}

/**
 * OAuth token
 */
export interface OAuthToken {
  accessToken: string;
  refreshToken?: string;
  expiresAt?: number;
  tokenType: string;
  scope?: string;
}

/**
 * Log entry for request logging
 */
export interface LogEntry {
  timestamp: string;
  connectionId: string;
  toolName: string;
  duration: number;
  success: boolean;
  errorCode?: string;
  errorMessage?: string;
  error?: string;
  request?: Record<string, unknown>;
  response?: Record<string, unknown>;
}

/**
 * Connection with auth token (for internal use)
 */
export interface ConnectionWithAuth extends Connection {
  token: OAuthToken;
}
