/**
 * Rename Connection API
 * 
 * Updates the display name of a connection
 */

import { NextRequest, NextResponse } from 'next/server';
import { loadConnections, saveConnections } from '@/lib/storage/json-storage';

export const dynamic = 'force-dynamic';

/**
 * PATCH /api/connections/[id]/rename
 * 
 * Rename a connection
 */
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json();
    const { name } = body;

    if (!name || typeof name !== 'string' || name.trim().length === 0) {
      return NextResponse.json(
        {
          success: false,
          error: 'Invalid name: must be a non-empty string',
        },
        { status: 400 }
      );
    }

    // Load connections
    const connections = await loadConnections();
    const connectionIndex = connections.findIndex(c => c.id === id);

    if (connectionIndex === -1) {
      return NextResponse.json(
        {
          success: false,
          error: `Connection ${id} not found`,
        },
        { status: 404 }
      );
    }

    // Update name
    connections[connectionIndex].name = name.trim();
    connections[connectionIndex].updatedAt = new Date().toISOString();

    // Save
    await saveConnections(connections);

    console.log(`[Connection] Renamed ${id} to "${name}"`);

    return NextResponse.json({
      success: true,
      connection: connections[connectionIndex],
    });

  } catch (error) {
    console.error('[Connection] Error renaming:', error);
    
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to rename connection',
      },
      { status: 500 }
    );
  }
}
