import { NextRequest, NextResponse } from 'next/server';
import { connectionManager } from '@/lib/mcp/connection-manager';

/**
 * POST /api/connections/[id]/test
 * Test a connection
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    
    await connectionManager.initialize();
    const success = await connectionManager.testConnection(id);

    return NextResponse.json({
      success: true,
      testPassed: success,
      message: success ? 'Connection test successful' : 'Connection test failed',
    });
  } catch (error) {
    return NextResponse.json({
      success: false,
      testPassed: false,
      error: error instanceof Error ? error.message : 'Connection test failed',
    }, { status: 500 });
  }
}
