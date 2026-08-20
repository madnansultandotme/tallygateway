import { NextRequest, NextResponse } from 'next/server';
import { TallyMcpClient } from '@/lib/tally/tally-mcp-client';
import { OAuthToken } from '@/lib/mcp/types';

// In-memory client for testing (in real app, this would be managed by ConnectionManager)
let testClient: TallyMcpClient | null = null;

/**
 * Test API route for TallyMcpClient
 * Tests client creation, connection, and basic operations
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { action } = body;

    switch (action) {
      case 'create': {
        // Create a test client with mock token
        const mockToken: OAuthToken = {
          accessToken: 'mock_access_token',
          refreshToken: 'mock_refresh_token',
          expiresAt: Date.now() + 3600000, // 1 hour from now
          tokenType: 'Bearer',
          scope: 'mcp',
        };

        testClient = new TallyMcpClient({
          connectionId: 'test_connection',
          token: mockToken,
          mcpEndpoint: 'https://api.tally.so/mcp',
        });

        return NextResponse.json({
          success: true,
          message: 'Client created successfully',
        });
      }

      case 'connect': {
        if (!testClient) {
          return NextResponse.json({
            success: false,
            error: 'Client not created. Run create action first.',
          }, { status: 400 });
        }

        try {
          await testClient.connect();
          return NextResponse.json({
            success: true,
            message: 'Connected successfully',
            details: {
              status: testClient.getStatus(),
            },
          });
        } catch (error: any) {
          // Expected to fail with mock token
          return NextResponse.json({
            success: false,
            error: error.message || 'Connection failed',
            expected: true,
            reason: 'Mock token is not valid for real Tally API',
          });
        }
      }

      case 'status': {
        if (!testClient) {
          return NextResponse.json({
            success: false,
            error: 'Client not created. Run create action first.',
          }, { status: 400 });
        }

        return NextResponse.json({
          success: true,
          status: testClient.getStatus(),
        });
      }

      case 'checkExpiration': {
        if (!testClient) {
          return NextResponse.json({
            success: false,
            error: 'Client not created. Run create action first.',
          }, { status: 400 });
        }

        return NextResponse.json({
          success: true,
          isExpired: testClient.isTokenExpired(),
        });
      }

      case 'listTools': {
        if (!testClient) {
          return NextResponse.json({
            success: false,
            error: 'Client not created. Run create action first.',
          }, { status: 400 });
        }

        try {
          const tools = await testClient.listTools();
          return NextResponse.json({
            success: true,
            tools,
            count: tools.length,
          });
        } catch (error: any) {
          return NextResponse.json({
            success: false,
            error: error.message || 'Failed to list tools',
            expected: true,
            reason: 'Not connected to real Tally MCP server',
          });
        }
      }

      case 'test': {
        if (!testClient) {
          return NextResponse.json({
            success: false,
            error: 'Client not created. Run create action first.',
          }, { status: 400 });
        }

        const testResult = await testClient.test();
        return NextResponse.json({
          success: true,
          testPassed: testResult,
          status: testClient.getStatus(),
        });
      }

      case 'cleanup': {
        if (testClient) {
          await testClient.disconnect();
          testClient = null;
        }

        return NextResponse.json({
          success: true,
          message: 'Client cleaned up',
        });
      }

      default:
        return NextResponse.json({
          success: false,
          error: `Unknown action: ${action}`,
        }, { status: 400 });
    }

  } catch (error) {
    return NextResponse.json({
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    }, { status: 500 });
  }
}

/**
 * Cleanup test client on server shutdown
 */
export async function DELETE() {
  if (testClient) {
    await testClient.disconnect();
    testClient = null;
  }

  return NextResponse.json({
    success: true,
    message: 'Test client cleaned up',
  });
}
