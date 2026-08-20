/**
 * Tool Registry
 * 
 * Manages tool discovery and caching across all connections.
 * Provides a unified view of all available tools from all MCP connections.
 */

import { Tool, GatewayError, ErrorCode } from './types';
import { connectionManager } from './connection-manager';
import { loadCapabilities, saveCapabilities } from '../storage/json-storage';

/**
 * Tool with connection metadata
 */
export interface ToolWithConnection extends Tool {
  connectionId: string;
  connectionName: string;
}

/**
 * Tool Registry Service
 */
class ToolRegistry {
  private static instance: ToolRegistry | null = null;
  private toolCache: Map<string, ToolWithConnection[]> = new Map();
  private initialized: boolean = false;

  private constructor() {}

  /**
   * Get singleton instance
   */
  static getInstance(): ToolRegistry {
    if (!ToolRegistry.instance) {
      ToolRegistry.instance = new ToolRegistry();
    }
    return ToolRegistry.instance;
  }

  /**
   * Initialize tool registry
   * Loads cached tools for all connections
   */
  async initialize(): Promise<void> {
    if (this.initialized) {
      return;
    }

    try {
      // Initialize connection manager first
      await connectionManager.initialize();
      
      const connections = await connectionManager.getConnections();
      
      for (const connection of connections) {
        try {
          // Load cached capabilities
          const tools = await loadCapabilities(connection.id);
          
          if (tools && tools.length > 0) {
            const toolsWithConnection = tools.map(tool => ({
              ...tool,
              connectionId: connection.id,
              connectionName: connection.name,
            }));
            
            this.toolCache.set(connection.id, toolsWithConnection);
          }
        } catch (error) {
          console.error(`Failed to load tools for connection ${connection.id}:`, error);
        }
      }

      this.initialized = true;
      console.log(`Tool registry initialized with ${this.toolCache.size} connection(s)`);
      
    } catch (error) {
      console.error('Failed to initialize tool registry:', error);
      throw new GatewayError(
        ErrorCode.INTERNAL_ERROR,
        'Failed to initialize tool registry',
        { error: error instanceof Error ? error.message : 'Unknown error' }
      );
    }
  }

  /**
   * Discover tools for a specific connection
   * Fetches tools from the MCP server and caches them
   */
  async discoverTools(connectionId: string): Promise<Tool[]> {
    try {
      const connection = await connectionManager.getConnection(connectionId);
      if (!connection) {
        throw new GatewayError(
          ErrorCode.CONNECTION_NOT_FOUND,
          `Connection ${connectionId} not found`,
          { connectionId }
        );
      }

      // Get client and list tools
      const client = connectionManager.getClient(connectionId);
      const tools = await client.listTools();

      // Save to cache
      await saveCapabilities(connectionId, tools);

      // Update in-memory cache
      const toolsWithConnection = tools.map(tool => ({
        ...tool,
        connectionId: connection.id,
        connectionName: connection.name,
      }));
      
      this.toolCache.set(connectionId, toolsWithConnection);

      return tools;
      
    } catch (error) {
      if (error instanceof GatewayError) {
        throw error;
      }
      
      throw new GatewayError(
        ErrorCode.MCP_CONNECTION_FAILED,
        `Failed to discover tools for connection ${connectionId}`,
        { 
          connectionId,
          error: error instanceof Error ? error.message : 'Unknown error'
        }
      );
    }
  }

  /**
   * Get tools for a specific connection
   */
  getTools(connectionId: string): ToolWithConnection[] {
    const tools = this.toolCache.get(connectionId);
    
    if (!tools) {
      return [];
    }

    return tools;
  }

  /**
   * Get all tools across all connections
   * Returns a unified list with connection metadata
   */
  getAllTools(): ToolWithConnection[] {
    const allTools: ToolWithConnection[] = [];
    
    for (const tools of this.toolCache.values()) {
      allTools.push(...tools);
    }

    return allTools;
  }

  /**
   * Get all tools grouped by connection
   */
  getToolsByConnection(): Map<string, ToolWithConnection[]> {
    return new Map(this.toolCache);
  }

  /**
   * Find a specific tool by name and connection
   */
  findTool(toolName: string, connectionId: string): ToolWithConnection | null {
    const tools = this.toolCache.get(connectionId);
    
    if (!tools) {
      return null;
    }

    return tools.find(tool => tool.name === toolName) || null;
  }

  /**
   * Find all tools with a specific name across all connections
   */
  findToolsByName(toolName: string): ToolWithConnection[] {
    const matchingTools: ToolWithConnection[] = [];
    
    for (const tools of this.toolCache.values()) {
      const matches = tools.filter(tool => tool.name === toolName);
      matchingTools.push(...matches);
    }

    return matchingTools;
  }

  /**
   * Search tools by name or description
   */
  searchTools(query: string): ToolWithConnection[] {
    const searchQuery = query.toLowerCase();
    const results: ToolWithConnection[] = [];
    
    for (const tools of this.toolCache.values()) {
      const matches = tools.filter(tool => 
        tool.name.toLowerCase().includes(searchQuery) ||
        tool.description.toLowerCase().includes(searchQuery)
      );
      results.push(...matches);
    }

    return results;
  }

  /**
   * Refresh tools for a specific connection
   */
  async refreshTools(connectionId: string): Promise<Tool[]> {
    return await this.discoverTools(connectionId);
  }

  /**
   * Refresh tools for all connections
   */
  async refreshAllTools(): Promise<Map<string, Tool[]>> {
    const results = new Map<string, Tool[]>();
    const connections = await connectionManager.getConnections();
    
    for (const connection of connections) {
      try {
        const tools = await this.discoverTools(connection.id);
        results.set(connection.id, tools);
      } catch (error) {
        console.error(`Failed to refresh tools for ${connection.id}:`, error);
        results.set(connection.id, []);
      }
    }

    return results;
  }

  /**
   * Remove tools for a connection (when connection is removed)
   */
  removeTools(connectionId: string): void {
    this.toolCache.delete(connectionId);
  }

  /**
   * Get tool statistics
   */
  getStats(): {
    totalConnections: number;
    totalTools: number;
    toolsByConnection: Record<string, number>;
    uniqueToolNames: number;
  } {
    const toolsByConnection: Record<string, number> = {};
    let totalTools = 0;
    const uniqueNames = new Set<string>();

    for (const [connectionId, tools] of this.toolCache.entries()) {
      toolsByConnection[connectionId] = tools.length;
      totalTools += tools.length;
      
      for (const tool of tools) {
        uniqueNames.add(tool.name);
      }
    }

    return {
      totalConnections: this.toolCache.size,
      totalTools,
      toolsByConnection,
      uniqueToolNames: uniqueNames.size,
    };
  }

  /**
   * Reset the tool registry (for testing)
   */
  reset(): void {
    this.toolCache.clear();
    this.initialized = false;
    ToolRegistry.instance = null;
  }
}

// Export singleton instance
export const toolRegistry = ToolRegistry.getInstance();
