/**
 * Tally MCP Client Implementation
 * Connects to Tally's MCP server at https://api.tally.so/mcp using HTTP transport
 */

import { Client } from '@modelcontextprotocol/client';
import { McpClient } from '../mcp/client';
import { Tool, ToolCallResponse, ConnectionStatus, OAuthToken, GatewayError, ErrorCode } from '../mcp/types';
import { appendLog } from '../storage/json-storage';

/**
 * Configuration for Tally MCP client
 */
export interface TallyMcpClientConfig {
  connectionId: string;
  token: OAuthToken;
  mcpEndpoint?: string;
}

/**
 * Tally MCP Client
 * Implements the McpClient interface for Tally's MCP server using HTTP fetch
 */
export class TallyMcpClient implements McpClient {
  private status: ConnectionStatus = 'disconnected';
  private tools: Tool[] = [];
  private config: TallyMcpClientConfig;
  private isConnected: boolean = false;
  private endpoint: string;

  constructor(config: TallyMcpClientConfig) {
    this.config = config;
    this.endpoint = config.mcpEndpoint || 'https://api.tally.so/mcp';
  }

  /**
   * Get authorization header
   */
  private getAuthHeader(): string {
    // Check if token is expired
    if (this.config.token.expiresAt && this.config.token.expiresAt < Date.now()) {
      throw new GatewayError(
        ErrorCode.AUTH_REQUIRED,
        'Access token has expired',
        { connectionId: this.config.connectionId }
      );
    }
    return `${this.config.token.tokenType} ${this.config.token.accessToken}`;
  }

  /**
   * Parse SSE (Server-Sent Events) response
   */
  private parseSSEResponse(sseText: string): any {
    const lines = sseText.trim().split('\n');
    let jsonData = '';
    
    for (const line of lines) {
      if (line.startsWith('data: ')) {
        jsonData += line.substring(6);
      }
    }
    
    if (!jsonData) {
      throw new Error('No data found in SSE response');
    }
    
    return JSON.parse(jsonData);
  }

  /**
   * Make an authenticated JSON-RPC request to the MCP server
   */
  private async mcpRequest(method: string, params?: any): Promise<any> {
    const startTime = Date.now();
    
    try {
      const response = await fetch(this.endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json, text/event-stream',
          'Authorization': this.getAuthHeader(),
        },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: Math.random().toString(36).substring(7),
          method,
          params: params || {},
        }),
      });

      if (!response.ok) {
        const errorText = await response.text();
        
        await appendLog({
          timestamp: new Date().toISOString(),
          connectionId: this.config.connectionId,
          toolName: `mcp_${method}`,
          duration: Date.now() - startTime,
          success: false,
          error: `HTTP ${response.status}: ${errorText}`,
        });
        
        throw new Error(`HTTP ${response.status}: ${errorText}`);
      }

      // Check content type to determine how to parse response
      const contentType = response.headers.get('content-type') || '';
      const responseText = await response.text();
      
      let data: any;
      
      if (contentType.includes('text/event-stream')) {
        // Parse SSE response
        data = this.parseSSEResponse(responseText);
      } else if (contentType.includes('application/json')) {
        // Parse JSON response
        data = JSON.parse(responseText);
      } else {
        // Try to parse as JSON by default
        try {
          data = JSON.parse(responseText);
        } catch {
          // If not JSON, try SSE
          data = this.parseSSEResponse(responseText);
        }
      }
      
      if (data.error) {
        await appendLog({
          timestamp: new Date().toISOString(),
          connectionId: this.config.connectionId,
          toolName: `mcp_${method}`,
          duration: Date.now() - startTime,
          success: false,
          error: `MCP Error: ${data.error.message}`,
        });
        
        throw new Error(`MCP Error: ${data.error.message}`);
      }

      await appendLog({
        timestamp: new Date().toISOString(),
        connectionId: this.config.connectionId,
        toolName: `mcp_${method}`,
        duration: Date.now() - startTime,
        success: true,
      });

      return data.result;
      
    } catch (error) {
      await appendLog({
        timestamp: new Date().toISOString(),
        connectionId: this.config.connectionId,
        toolName: `mcp_${method}`,
        duration: Date.now() - startTime,
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      });
      
      throw error;
    }
  }

  /**
   * Connect to Tally's MCP server (initialize)
   */
  async connect(): Promise<void> {
    const startTime = Date.now();
    
    try {
      console.log(`[Tally MCP] Connecting to ${this.endpoint}...`);
      
      // Initialize connection by calling the initialize method
      const initResult = await this.mcpRequest('initialize', {
        protocolVersion: '2024-11-05',
        capabilities: {
          tools: {},
        },
        clientInfo: {
          name: 'tally-mcp-gateway',
          version: '1.0.0',
        },
      });

      console.log('[Tally MCP] Initialization result:', initResult);

      // Skip the initialized notification as Tally doesn't require it
      // According to MCP spec, some servers don't need this notification
      
      this.isConnected = true;
      this.status = 'connected';
      
      // Discover tools immediately after connecting
      await this.discoverTools();
      
      console.log(`[Tally MCP] Connected successfully (${Date.now() - startTime}ms)`);
      
    } catch (error) {
      this.status = 'error';
      this.isConnected = false;
      
      console.error('[Tally MCP] Connection failed:', error);
      
      throw new GatewayError(
        ErrorCode.MCP_CONNECTION_FAILED,
        `Failed to connect to Tally MCP: ${error instanceof Error ? error.message : 'Unknown error'}`,
        { 
          connectionId: this.config.connectionId,
          endpoint: this.endpoint
        }
      );
    }
  }

  /**
   * Disconnect from Tally's MCP server
   */
  async disconnect(): Promise<void> {
    try {
      this.isConnected = false;
      this.status = 'disconnected';
      this.tools = [];
      console.log('[Tally MCP] Disconnected');
    } catch (error) {
      console.error('[Tally MCP] Error disconnecting:', error);
      this.status = 'error';
    }
  }

  /**
   * Discover and cache available tools
   */
  private async discoverTools(): Promise<void> {
    const startTime = Date.now();
    
    if (!this.isConnected) {
      throw new GatewayError(
        ErrorCode.MCP_CONNECTION_FAILED,
        'Cannot discover tools: not connected',
        { connectionId: this.config.connectionId }
      );
    }

    try {
      console.log('[Tally MCP] Discovering tools...');
      
      const result = await this.mcpRequest('tools/list', {});
      
      this.tools = (result.tools || []).map((tool: any) => ({
        name: tool.name,
        description: tool.description || '',
        inputSchema: tool.inputSchema || {},
      }));
      
      console.log(`[Tally MCP] Discovered ${this.tools.length} tools:`, this.tools.map(t => t.name));
      
      await appendLog({
        timestamp: new Date().toISOString(),
        connectionId: this.config.connectionId,
        toolName: 'tools_list',
        duration: Date.now() - startTime,
        success: true,
        response: {
          toolCount: this.tools.length,
          tools: this.tools.map(t => t.name),
        },
      });
      
    } catch (error) {
      console.error('[Tally MCP] Failed to discover tools:', error);
      
      await appendLog({
        timestamp: new Date().toISOString(),
        connectionId: this.config.connectionId,
        toolName: 'tools_list',
        duration: Date.now() - startTime,
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      });
      
      throw new GatewayError(
        ErrorCode.MCP_CONNECTION_FAILED,
        `Failed to discover tools: ${error instanceof Error ? error.message : 'Unknown error'}`,
        { connectionId: this.config.connectionId }
      );
    }
  }

  /**
   * List available tools
   */
  async listTools(): Promise<Tool[]> {
    if (!this.isConnected) {
      throw new GatewayError(
        ErrorCode.MCP_CONNECTION_FAILED,
        'Cannot list tools: not connected',
        { connectionId: this.config.connectionId }
      );
    }

    // Return cached tools if available
    if (this.tools.length > 0) {
      return this.tools;
    }

    // Otherwise discover tools
    await this.discoverTools();
    return this.tools;
  }

  /**
   * Call a tool on Tally's MCP server
   */
  async callTool(name: string, args: Record<string, unknown>): Promise<ToolCallResponse> {
    const startTime = Date.now();
    
    if (!this.isConnected) {
      throw new GatewayError(
        ErrorCode.MCP_CONNECTION_FAILED,
        'Cannot call tool: not connected',
        { connectionId: this.config.connectionId, tool: name }
      );
    }

    try {
      // Check if tool exists
      const toolExists = this.tools.some(t => t.name === name);
      if (!toolExists) {
        throw new GatewayError(
          ErrorCode.TOOL_NOT_FOUND,
          `Tool '${name}' not found in connection`,
          { 
            connectionId: this.config.connectionId, 
            tool: name,
            availableTools: this.tools.map(t => t.name)
          }
        );
      }

      console.log(`[Tally MCP] Calling tool: ${name}`, args);

      // Call the tool
      const result = await this.mcpRequest('tools/call', {
        name,
        arguments: args,
      });

      console.log(`[Tally MCP] Tool call result:`, result);

      await appendLog({
        timestamp: new Date().toISOString(),
        connectionId: this.config.connectionId,
        toolName: name,
        duration: Date.now() - startTime,
        success: !result.isError,
        request: { arguments: args },
        response: { 
          contentCount: result.content?.length || 0,
          isError: result.isError 
        },
      });

      // Convert MCP result to our ToolCallResponse format
      return {
        content: result.content || [],
        isError: result.isError || false,
      };

    } catch (error) {
      await appendLog({
        timestamp: new Date().toISOString(),
        connectionId: this.config.connectionId,
        toolName: name,
        duration: Date.now() - startTime,
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
        request: { arguments: args },
      });

      // If it's already a GatewayError, rethrow it
      if (error instanceof GatewayError) {
        throw error;
      }

      // Otherwise wrap it
      console.error(`[Tally MCP] Tool call failed:`, error);
      
      throw new GatewayError(
        ErrorCode.MCP_CONNECTION_FAILED,
        `Tool call failed: ${error instanceof Error ? error.message : 'Unknown error'}`,
        { 
          connectionId: this.config.connectionId, 
          tool: name,
          arguments: args 
        }
      );
    }
  }

  /**
   * Get current connection status
   */
  getStatus(): ConnectionStatus {
    return this.status;
  }

  /**
   * Test if the connection is working
   */
  async test(): Promise<boolean> {
    try {
      if (!this.isConnected) {
        await this.connect();
      }

      // Try to list tools as a health check
      await this.listTools();
      
      this.status = 'connected';
      return true;
    } catch (error) {
      console.error('[Tally MCP] Test failed:', error);
      this.status = 'error';
      return false;
    }
  }

  /**
   * Refresh the OAuth token
   * This should be called when the token is about to expire
   */
  updateToken(token: OAuthToken): void {
    this.config.token = token;
    
    // If we're connected, we need to reconnect with the new token
    if (this.isConnected) {
      // Mark as needing reconnection
      this.status = 'auth_required';
    }
  }

  /**
   * Check if token is expired or about to expire (within 5 minutes)
   */
  isTokenExpired(): boolean {
    if (!this.config.token.expiresAt) {
      return false;
    }
    
    const expiresAt = this.config.token.expiresAt;
    const now = Date.now();
    const fiveMinutes = 5 * 60 * 1000;
    
    return expiresAt < (now + fiveMinutes);
  }
}
