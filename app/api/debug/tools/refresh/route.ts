import { NextResponse } from 'next/server';
import { toolRegistry } from '@/lib/mcp/tool-registry';

/**
 * POST /api/debug/tools/refresh
 * Refresh tools for all connections
 */
export async function POST() {
  try {
    await toolRegistry.initialize();
    const results = await toolRegistry.refreshAllTools();

    let totalTools = 0;
    for (const tools of results.values()) {
      totalTools += tools.length;
    }

    return NextResponse.json({
      success: true,
      message: 'Tools refreshed successfully',
      totalConnections: results.size,
      totalTools,
    });
  } catch (error) {
    return NextResponse.json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to refresh tools',
    }, { status: 500 });
  }
}
