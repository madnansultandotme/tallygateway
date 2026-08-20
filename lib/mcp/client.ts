/**
 * MCP Client interface
 * 
 * This abstraction allows the gateway to support multiple MCP providers
 * (Tally, Notion, Slack, etc.) without changing the core routing logic.
 */

import { Tool, ToolCallResponse, ConnectionStatus } from './types';

/**
 * Generic MCP Client interface
 */
export interface McpClient {
  /**
   * Connect to the MCP server
   */
  connect(): Promise<void>;

  /**
   * Disconnect from the MCP server
   */
  disconnect(): Promise<void>;

  /**
   * List available tools from the MCP server
   */
  listTools(): Promise<Tool[]>;

  /**
   * Call a tool on the MCP server
   * @param name Tool name
   * @param args Tool arguments
   */
  callTool(name: string, args: Record<string, unknown>): Promise<ToolCallResponse>;

  /**
   * Get current connection status
   */
  getStatus(): ConnectionStatus;

  /**
   * Test if the connection is working
   */
  test(): Promise<boolean>;
}
