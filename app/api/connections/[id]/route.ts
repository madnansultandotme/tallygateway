import { NextRequest, NextResponse } from 'next/server';
import { connectionManager } from '@/lib/mcp/connection-manager';

/**
 * GET /api/connections/[id]
 * Get a specific connection
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    
    await connectionManager.initialize();
    const connection = await connectionManager.getConnection(id);

    if (!connection) {
      return NextResponse.json({
        success: false,
        error: 'Connection not found',
      }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      connection,
    });
  } catch (error) {
    return NextResponse.json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to get connection',
    }, { status: 500 });
  }
}

/**
 * PATCH /api/connections/[id]
 * Update connection metadata
 */
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json();

    await connectionManager.initialize();
    const connection = await connectionManager.updateConnection(id, {
      name: body.name,
      workspace: body.workspace,
    });

    return NextResponse.json({
      success: true,
      connection,
    });
  } catch (error) {
    return NextResponse.json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to update connection',
    }, { status: 500 });
  }
}

/**
 * DELETE /api/connections/[id]
 * Remove a connection
 */
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    
    await connectionManager.initialize();
    await connectionManager.removeConnection(id);

    return NextResponse.json({
      success: true,
      message: 'Connection removed successfully',
    });
  } catch (error) {
    return NextResponse.json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to remove connection',
    }, { status: 500 });
  }
}
