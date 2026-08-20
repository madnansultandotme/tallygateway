import { NextResponse } from 'next/server';
import { toolRegistry } from '@/lib/mcp/tool-registry';

/**
 * GET /api/debug/tools
 * Get all tools across all connections
 */
export async function GET() {
  try {
    // Initialize registry if needed
    await toolRegistry.initialize();

    const tools = toolRegistry.getAllTools();
    const stats = toolRegistry.getStats();

    return NextResponse.json({
      success: true,
      tools,
      stats,
    });
  } catch (error) {
    return NextResponse.json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to load tools',
    }, { status: 500 });
  }
}
