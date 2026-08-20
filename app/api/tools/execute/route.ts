/**
 * Tool Execution API
 * 
 * Executes MCP tools by routing calls to the appropriate connection.
 * This is the core routing layer for the multi-tenant MCP gateway.
 */

import { NextRequest, NextResponse } from 'next/server';
import { connectionManager } from '@/lib/mcp/connection-manager';
import { toolRegistry } from '@/lib/mcp/tool-registry';
import { GatewayError, ErrorCode } from '@/lib/mcp/types';

export const dynamic = 'force-dynamic';

/**
 * POST /api/tools/execute
 * 
 * Execute an MCP tool on a specific connection
 * 
 * Body:
 * {
 *   "connectionId": "conn_xxx",
 *   "toolName": "list_forms",
 *   "arguments": { ... }
 * }
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { connectionId, toolName, arguments: toolArgs } = body;

    // Validate request
    if (!connectionId) {
      return NextResponse.json(
        {
          success: false,
          error: 'Missing required field: connectionId',
        },
        { status: 400 }
      );
    }

    if (!toolName) {
      return NextResponse.json(
        {
          success: false,
          error: 'Missing required field: toolName',
        },
        { status: 400 }
      );
    }

    // Initialize tool registry
    await toolRegistry.initialize();

    // Verify tool exists for this connection
    const tool = toolRegistry.findTool(toolName, connectionId);
    if (!tool) {
      return NextResponse.json(
        {
          success: false,
          error: `Tool '${toolName}' not found for connection ${connectionId}`,
          availableTools: toolRegistry.getTools(connectionId).map(t => t.name),
        },
        { status: 404 }
      );
    }

    console.log(`[Tool Execute] Executing ${toolName} on ${connectionId}`);
    console.log(`[Tool Execute] Arguments:`, toolArgs);

    // Get client and execute tool
    const client = connectionManager.getClient(connectionId);
    const result = await client.callTool(toolName, toolArgs || {});

    console.log(`[Tool Execute] Result:`, result);

    return NextResponse.json({
      success: true,
      connectionId,
      toolName,
      result,
    });

  } catch (error) {
    console.error('[Tool Execute] Error:', error);

    if (error instanceof GatewayError) {
      return NextResponse.json(
        {
          success: false,
          error: error.message,
          code: error.code,
          details: error.details,
        },
        { status: error.code === ErrorCode.CONNECTION_NOT_FOUND ? 404 : 500 }
      );
    }

    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 }
    );
  }
}
