/**
 * MCP Gateway Server Endpoint
 * 
 * Exposes a unified MCP server interface at /mcp
 * that aggregates tools from all connected Tally accounts.
 * 
 * MCP clients (Claude Desktop, Kiro, etc.) can connect to:
 * http://localhost:3000/mcp
 */

import { NextRequest, NextResponse } from 'next/server';
import { toolRegistry } from '@/lib/mcp/tool-registry';
import { connectionManager } from '@/lib/mcp/connection-manager';
import { GatewayError } from '@/lib/mcp/types';

export const dynamic = 'force-dynamic';

/**
 * Handle MCP JSON-RPC requests
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { jsonrpc, id, method, params } = body;

    console.log(`[MCP Gateway] Received request: ${method}`, params);

    // Validate JSON-RPC 2.0 format
    if (jsonrpc !== '2.0') {
      return createErrorResponse(id, -32600, 'Invalid Request: jsonrpc must be "2.0"');
    }

    // Initialize registries
    await connectionManager.initialize();
    await toolRegistry.initialize();

    // Route the method
    let result;
    switch (method) {
      case 'initialize':
        result = await handleInitialize(params);
        break;
      
      case 'tools/list':
        result = await handleToolsList();
        break;
      
      case 'tools/call':
        result = await handleToolsCall(params);
        break;
      
      case 'resources/list':
        result = { resources: [] };
        break;
      
      case 'resources/templates/list':
        result = { resourceTemplates: [] };
        break;
      
      case 'prompts/list':
        result = { prompts: [] };
        break;
      
      case 'notifications/initialized':
      case 'notifications/cancelled':
      case 'notifications/progress':
        // Notifications don't require a response in JSON-RPC
        return new NextResponse(null, { status: 204 });
      
      default:
        return createErrorResponse(id, -32601, `Method not found: ${method}`);
    }

    // Return successful response
    return NextResponse.json({
      jsonrpc: '2.0',
      id,
      result,
    }, {
      headers: {
        'Content-Type': 'application/json',
      },
    });

  } catch (error) {
    console.error('[MCP Gateway] Error:', error);
    
    const body = await request.json().catch(() => ({}));
    
    if (error instanceof GatewayError) {
      return createErrorResponse(
        body?.id || null,
        -32603,
        error.message,
        error.details
      );
    }

    return createErrorResponse(
      body?.id || null,
      -32603,
      error instanceof Error ? error.message : 'Internal error'
    );
  }
}

/**
 * Handle initialize request
 */
async function handleInitialize(params: any) {
  const connections = await connectionManager.getConnections();
  const stats = toolRegistry.getStats();

  // Build connection list for instructions
  const connectionList = connections
    .map(c => `  - "${c.name}" (ID: ${c.id})`)
    .join('\n');

  return {
    protocolVersion: '2024-11-05',
    capabilities: {
      tools: {
        listChanged: true,
      },
      resources: {
        listChanged: false,
      },
      prompts: {
        listChanged: false,
      },
    },
    serverInfo: {
      name: 'Tally MCP Gateway',
      version: '1.0.0',
    },
    instructions: `# Tally MCP Gateway

This is a multi-tenant MCP gateway that aggregates tools from ${connections.length} connected Tally account(s).

## Available Connections

${connectionList || '(No connections yet)'}

## Available Tools
- Total tools: ${stats.totalTools}
- Unique tool names: ${stats.uniqueToolNames}
- Connections: ${connections.length}

## How to Use Specific Connections

You can direct tool calls to a specific Tally account using either method:

### Method 1: By Connection Name (Recommended)
Add \`_connectionName\` to your tool arguments:
\`\`\`json
{
  "name": "list_forms",
  "arguments": {
    "_connectionName": "Personal Account",
    "workspaceId": "ws_123"
  }
}
\`\`\`

### Method 2: By Connection ID
Add \`_connectionId\` to your tool arguments:
\`\`\`json
{
  "name": "list_forms",
  "arguments": {
    "_connectionId": "conn_abc123",
    "workspaceId": "ws_123"
  }
}
\`\`\`

### Default Behavior
If you don't specify a connection, the gateway uses the **first available connection**.

## Connection Routing Strategy

When you specify a connection:
- The gateway routes the tool call to that specific Tally account
- The \`_connectionName\` or \`_connectionId\` argument is automatically removed before calling the tool
- If the connection doesn't exist or doesn't have that tool, you'll get an error

## Tool Calling Pattern

1. Call \`list_workspaces\` to see available workspaces
2. Call \`list_forms\` to see forms in a workspace
3. Call \`create_new_form\` to create a new form
4. Call \`save_form\` to persist changes

**Example: Creating a form in a specific account**
\`\`\`json
{
  "name": "create_new_form",
  "arguments": {
    "_connectionName": "Work Account",
    "workspaceId": "ws_work_123",
    "title": "Employee Feedback Form"
  }
}
\`\`\`

For detailed tool documentation, call \`tools/list\` to see all available tools and their schemas.
`,
  };
}

/**
 * Handle tools/list request
 */
async function handleToolsList() {
  const allTools = toolRegistry.getAllTools();
  
  // Deduplicate tools by name (use first occurrence)
  const uniqueTools = new Map();
  
  for (const tool of allTools) {
    if (!uniqueTools.has(tool.name)) {
      uniqueTools.set(tool.name, {
        name: tool.name,
        description: tool.description,
        inputSchema: tool.inputSchema,
        // Store connection metadata for routing
        _connectionId: tool.connectionId,
      });
    }
  }

  const tools = Array.from(uniqueTools.values()).map(tool => ({
    name: tool.name,
    description: tool.description,
    inputSchema: tool.inputSchema,
  }));

  console.log(`[MCP Gateway] Returning ${tools.length} unique tools from ${allTools.length} total`);

  return { tools };
}

/**
 * Handle tools/call request
 */
async function handleToolsCall(params: any) {
  const { name, arguments: args } = params;

  if (!name) {
    throw new Error('Missing required parameter: name');
  }

  console.log(`[MCP Gateway] Tool call: ${name}`, args);

  // Check for connection preference in arguments
  const preferredConnectionId = args?._connectionId;
  const preferredConnectionName = args?._connectionName;
  
  // Remove routing hints from actual tool arguments
  if (args) {
    delete args._connectionId;
    delete args._connectionName;
  }

  // Find tool across all connections
  const matchingTools = toolRegistry.findToolsByName(name);
  
  if (matchingTools.length === 0) {
    throw new Error(`Tool '${name}' not found in any connection`);
  }

  let connectionId: string;

  // Strategy 1: Explicit connection ID
  if (preferredConnectionId) {
    const tool = matchingTools.find(t => t.connectionId === preferredConnectionId);
    if (!tool) {
      throw new Error(
        `Tool '${name}' not found in connection ${preferredConnectionId}. ` +
        `Available connections: ${matchingTools.map(t => t.connectionId).join(', ')}`
      );
    }
    connectionId = preferredConnectionId;
    console.log(`[MCP Gateway] Using explicit connection ID: ${connectionId}`);
  }
  // Strategy 2: Connection name (case-insensitive)
  else if (preferredConnectionName) {
    const normalizedName = preferredConnectionName.toLowerCase().trim();
    const tool = matchingTools.find(t => 
      t.connectionName.toLowerCase().trim() === normalizedName
    );
    if (!tool) {
      const availableNames = matchingTools.map(t => t.connectionName).join(', ');
      throw new Error(
        `Tool '${name}' not found in connection named "${preferredConnectionName}". ` +
        `Available connections: ${availableNames}`
      );
    }
    connectionId = tool.connectionId;
    console.log(`[MCP Gateway] Using connection by name: "${tool.connectionName}" (${connectionId})`);
  }
  // Strategy 3: Default (first available)
  else {
    const tool = matchingTools[0];
    connectionId = tool.connectionId;
    console.log(`[MCP Gateway] Using first available connection: ${tool.connectionName} (${connectionId})`);
  }

  // Execute the tool
  const client = connectionManager.getClient(connectionId);
  const result = await client.callTool(name, args || {});

  console.log(`[MCP Gateway] Tool result from ${connectionId}:`, result);

  return result;
}

/**
 * Create a JSON-RPC error response
 */
function createErrorResponse(id: any, code: number, message: string, data?: any) {
  return NextResponse.json({
    jsonrpc: '2.0',
    id,
    error: {
      code,
      message,
      data,
    },
  }, {
    status: 200, // JSON-RPC errors use 200 status
    headers: {
      'Content-Type': 'application/json',
    },
  });
}

/**
 * Handle GET requests (for debugging)
 */
export async function GET() {
  try {
    await connectionManager.initialize();
    await toolRegistry.initialize();
    
    const connections = await connectionManager.getConnections();
    const stats = toolRegistry.getStats();

    return NextResponse.json({
      server: 'Tally MCP Gateway',
      version: '1.0.0',
      endpoint: '/mcp',
      protocol: 'MCP JSON-RPC 2.0',
      status: 'running',
      connections: connections.length,
      stats,
      usage: {
        description: 'This is an MCP server endpoint. MCP clients should POST JSON-RPC 2.0 requests to this URL.',
        example: {
          jsonrpc: '2.0',
          id: 1,
          method: 'initialize',
          params: {
            protocolVersion: '2024-11-05',
            capabilities: {},
            clientInfo: {
              name: 'my-client',
              version: '1.0.0',
            },
          },
        },
      },
    });
  } catch (error) {
    return NextResponse.json({
      server: 'Tally MCP Gateway',
      status: 'error',
      error: error instanceof Error ? error.message : 'Unknown error',
    }, { status: 500 });
  }
}
