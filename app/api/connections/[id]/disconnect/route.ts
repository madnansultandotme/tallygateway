import { NextRequest, NextResponse } from 'next/server';
import { connectionManager } from '@/lib/mcp/connection-manager';

/**
 * POST /api/connections/[id]/disconnect
 * Disconnect a connection
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    
    await connectionManager.initialize();
    await connectionManager.disconnect(id);

    return NextResponse.json({
      success: true,
      message: 'Connection disconnected successfully',
    });
  } catch (error) {
    return NextResponse.json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to disconnect connection',
    }, { status: 500 });
  }
}
