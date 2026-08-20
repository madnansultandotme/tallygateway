/**
 * Connection Manager
 * 
 * Manages the lifecycle of multiple Tally MCP connections:
 * - Loading connections from storage
 * - Creating and maintaining MCP client instances
 * - Handling connection state and health
 * - Providing access to clients for routing
 */

import { Connection, ConnectionStatus, OAuthToken, GatewayError, ErrorCode } from './types';
import { McpClient } from './client';
import { TallyMcpClient } from '../tally/tally-mcp-client';
import { refreshOAuthToken } from '../tally/token-refresh';
import {
  loadConnections,
  saveConnections,
  loadAuthToken,
  saveAuthToken,
  deleteAuthToken,
  deleteCapabilities,
} from '../storage/json-storage';

/**
 * Singleton Connection Manager
 */
class ConnectionManager {
  private static instance: ConnectionManager | null = null;
  private clients: Map<string, McpClient> = new Map();
  private initialized: boolean = false;

  private constructor() {}

  /**
   * Get singleton instance
   */
  static getInstance(): ConnectionManager {
    if (!ConnectionManager.instance) {
      ConnectionManager.instance = new ConnectionManager();
    }
    return ConnectionManager.instance;
  }

  /**
   * Initialize connection manager
   * Loads all connections from storage and creates client instances
   */
  async initialize(): Promise<void> {
    if (this.initialized) {
      return;
    }

    try {
      const connections = await loadConnections();
      
      // Create client instances for all connections
      for (const connection of connections) {
        try {
          await this.createClient(connection);
        } catch (error) {
          console.error(`Failed to create client for connection ${connection.id}:`, error);
          // Update connection status to error
          connection.status = 'error';
        }
      }

      // Save updated connections
      await saveConnections(connections);
      this.initialized = true;
      
      console.log(`Initialized ${this.clients.size} connection(s)`);
    } catch (error) {
      console.error('Failed to initialize connection manager:', error);
      throw new GatewayError(
        ErrorCode.INTERNAL_ERROR,
        'Failed to initialize connection manager',
        { error: error instanceof Error ? error.message : 'Unknown error' }
      );
    }
  }

  /**
   * Create a new connection after OAuth
   * This is called by the OAuth callback route
   */
  async createConnection(
    connection: Connection,
    token: OAuthToken,
    clientId: string,
    clientSecret: string
  ): Promise<void> {
    try {
      // Save connection and token
      const connections = await loadConnections();
      connections.push(connection);
      await saveConnections(connections);
      await saveAuthToken(connection.id, token, clientId, clientSecret);

      // Create client instance
      await this.createClient(connection);
      
    } catch (error) {
      throw new GatewayError(
        ErrorCode.INTERNAL_ERROR,
        'Failed to create connection',
        { 
          connectionId: connection.id,
          error: error instanceof Error ? error.message : 'Unknown error'
        }
      );
    }
  }

  /**
   * Create a client instance for a connection
   */
  private async createClient(connection: Connection): Promise<void> {
    try {
      // Load auth token
      const token = await loadAuthToken(connection.id);
      if (!token) {
        throw new Error('No auth token found for connection');
      }

      // Create appropriate client based on provider
      let client: McpClient;
      
      switch (connection.provider) {
        case 'tally':
          client = new TallyMcpClient({
            connectionId: connection.id,
            token,
            mcpEndpoint: connection.mcpEndpoint,
          });
          break;
        
        default:
          throw new Error(`Unsupported provider: ${connection.provider}`);
      }

      // Connect to the MCP server
      await client.connect();

      // Store client instance
      this.clients.set(connection.id, client);
      
    } catch (error) {
      console.error(`Failed to create client for ${connection.id}:`, error);
      throw error;
    }
  }

  /**
   * Get a connection by ID
   */
  async getConnection(connectionId: string): Promise<Connection | null> {
    const connections = await loadConnections();
    return connections.find(c => c.id === connectionId) || null;
  }

  /**
   * Get all connections
   */
  async getConnections(): Promise<Connection[]> {
    return await loadConnections();
  }

  /**
   * Set all connections (reorder or update the entire list)
   */
  async setConnections(connections: Connection[]): Promise<void> {
    try {
      await saveConnections(connections);
      console.log(`[Connection Manager] Updated connections order`);
    } catch (error) {
      throw new GatewayError(
        ErrorCode.INTERNAL_ERROR,
        'Failed to update connections',
        { error: error instanceof Error ? error.message : 'Unknown error' }
      );
    }
  }

  /**
   * Get MCP client instance for a connection
   */
  getClient(connectionId: string): McpClient {
    const client = this.clients.get(connectionId);
    
    if (!client) {
      throw new GatewayError(
        ErrorCode.CONNECTION_NOT_FOUND,
        `Connection ${connectionId} not found`,
        { connectionId }
      );
    }

    return client;
  }

  /**
   * Check if a client exists for a connection
   */
  hasClient(connectionId: string): boolean {
    return this.clients.has(connectionId);
  }

  /**
   * Disconnect a connection
   */
  async disconnect(connectionId: string): Promise<void> {
    try {
      const client = this.clients.get(connectionId);
      
      if (client) {
        await client.disconnect();
        this.clients.delete(connectionId);
      }

      // Update connection status
      const connections = await loadConnections();
      const connection = connections.find(c => c.id === connectionId);
      
      if (connection) {
        connection.status = 'disconnected';
        connection.updatedAt = new Date().toISOString();
        await saveConnections(connections);
      }
      
    } catch (error) {
      throw new GatewayError(
        ErrorCode.INTERNAL_ERROR,
        'Failed to disconnect connection',
        { 
          connectionId,
          error: error instanceof Error ? error.message : 'Unknown error'
        }
      );
    }
  }

  /**
   * Remove a connection completely
   */
  async removeConnection(connectionId: string): Promise<void> {
    try {
      // Disconnect if connected
      if (this.clients.has(connectionId)) {
        await this.disconnect(connectionId);
      }

      // Delete from storage
      const connections = await loadConnections();
      const filtered = connections.filter(c => c.id !== connectionId);
      await saveConnections(filtered);
      
      // Delete auth token and capabilities
      await deleteAuthToken(connectionId);
      await deleteCapabilities(connectionId);
      
    } catch (error) {
      throw new GatewayError(
        ErrorCode.INTERNAL_ERROR,
        'Failed to remove connection',
        { 
          connectionId,
          error: error instanceof Error ? error.message : 'Unknown error'
        }
      );
    }
  }

  /**
   * Test a connection
   */
  async testConnection(connectionId: string): Promise<boolean> {
    try {
      const client = this.getClient(connectionId);
      const result = await client.test();
      
      // Update connection status
      const connections = await loadConnections();
      const connection = connections.find(c => c.id === connectionId);
      
      if (connection) {
        connection.status = result ? 'connected' : 'error';
        connection.updatedAt = new Date().toISOString();
        await saveConnections(connections);
      }
      
      return result;
      
    } catch (error) {
      // Update status to error
      const connections = await loadConnections();
      const connection = connections.find(c => c.id === connectionId);
      
      if (connection) {
        connection.status = 'error';
        connection.updatedAt = new Date().toISOString();
        await saveConnections(connections);
      }
      
      return false;
    }
  }

  /**
   * Refresh authentication for a connection
   * Uses stored OAuth credentials to refresh the access token
   */
  async refreshAuthentication(connectionId: string): Promise<void> {
    try {
      // Refresh the OAuth token using stored credentials
      const newToken = await refreshOAuthToken(connectionId);

      // Update the client with the new token
      const client = this.clients.get(connectionId);
      if (client instanceof TallyMcpClient) {
        client.updateToken(newToken);
      }

      // Update connection status
      const connections = await loadConnections();
      const connection = connections.find(c => c.id === connectionId);
      
      if (connection) {
        connection.status = 'connected';
        connection.updatedAt = new Date().toISOString();
        await saveConnections(connections);
      }

      console.log(`[Connection Manager] Successfully refreshed authentication for ${connectionId}`);
      
    } catch (error) {
      console.error(`[Connection Manager] Failed to refresh authentication for ${connectionId}:`, error);
      
      // Update status to require re-authentication
      const connections = await loadConnections();
      const connection = connections.find(c => c.id === connectionId);
      
      if (connection) {
        connection.status = 'auth_required';
        connection.updatedAt = new Date().toISOString();
        await saveConnections(connections);
      }
      
      throw new GatewayError(
        ErrorCode.AUTH_REQUIRED,
        'Failed to refresh token. Please reconnect.',
        { 
          connectionId,
          error: error instanceof Error ? error.message : 'Unknown error'
        }
      );
    }
  }

  /**
   * Update connection metadata (name, etc.)
   */
  async updateConnection(
    connectionId: string,
    updates: Partial<Pick<Connection, 'name' | 'workspace'>>
  ): Promise<Connection> {
    try {
      const connections = await loadConnections();
      const connection = connections.find(c => c.id === connectionId);
      
      if (!connection) {
        throw new GatewayError(
          ErrorCode.CONNECTION_NOT_FOUND,
          `Connection ${connectionId} not found`,
          { connectionId }
        );
      }

      // Apply updates
      if (updates.name) connection.name = updates.name;
      if (updates.workspace) connection.workspace = updates.workspace;
      connection.updatedAt = new Date().toISOString();

      await saveConnections(connections);
      
      return connection;
      
    } catch (error) {
      if (error instanceof GatewayError) {
        throw error;
      }
      
      throw new GatewayError(
        ErrorCode.INTERNAL_ERROR,
        'Failed to update connection',
        { 
          connectionId,
          error: error instanceof Error ? error.message : 'Unknown error'
        }
      );
    }
  }

  /**
   * Get connection statistics
   */
  async getStats(): Promise<{
    total: number;
    connected: number;
    disconnected: number;
    authRequired: number;
    error: number;
  }> {
    const connections = await loadConnections();
    
    return {
      total: connections.length,
      connected: connections.filter(c => c.status === 'connected').length,
      disconnected: connections.filter(c => c.status === 'disconnected').length,
      authRequired: connections.filter(c => c.status === 'auth_required').length,
      error: connections.filter(c => c.status === 'error').length,
    };
  }

  /**
   * Reset the connection manager (for testing)
   */
  reset(): void {
    this.clients.clear();
    this.initialized = false;
    ConnectionManager.instance = null;
  }
}

// Export singleton instance
export const connectionManager = ConnectionManager.getInstance();
