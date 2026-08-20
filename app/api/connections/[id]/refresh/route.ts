import { NextRequest, NextResponse } from 'next/server';
import { connectionManager } from '@/lib/mcp/connection-manager';
import { saveCapabilities } from '@/lib/storage/json-storage';

/**
 * POST /api/connections/[id]/refresh
 * Refresh capabilities (re-discover tools)
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    
    await connectionManager.initialize();
    const client = connectionManager.getClient(id);
    
    // Re-discover tools
    const tools = await client.listTools();
    
    // Save updated capabilities
    await saveCapabilities(id, tools);
    
    // Update connection timestamp
    const connection = await connectionManager.getConnection(id);
    if (connection) {
      await connectionManager.updateConnection(id, {});
    }

    return NextResponse.json({
      success: true,
      message: 'Capabilities refreshed successfully',
      toolCount: tools.length,
      tools,
    });
  } catch (error) {
    return NextResponse.json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to refresh capabilities',
    }, { status: 500 });
  }
}
