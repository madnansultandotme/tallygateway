import { NextRequest, NextResponse } from 'next/server';
import { toolRegistry } from '@/lib/mcp/tool-registry';

/**
 * GET /api/debug/tools/search?q=query
 * Search tools by name or description
 */
export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const query = searchParams.get('q');

    if (!query) {
      return NextResponse.json({
        success: false,
        error: 'Missing search query parameter "q"',
      }, { status: 400 });
    }

    await toolRegistry.initialize();
    const results = toolRegistry.searchTools(query);

    return NextResponse.json({
      success: true,
      query,
      results,
      count: results.length,
    });
  } catch (error) {
    return NextResponse.json({
      success: false,
      error: error instanceof Error ? error.message : 'Search failed',
    }, { status: 500 });
  }
}
