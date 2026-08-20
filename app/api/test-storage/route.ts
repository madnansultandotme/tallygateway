import { NextResponse } from 'next/server';
import { v4 as uuidv4 } from 'uuid';
import {
  loadConnections,
  saveConnections,
  loadAuthToken,
  saveAuthToken,
  deleteAuthToken,
  loadCapabilities,
  saveCapabilities,
  deleteCapabilities,
  appendLog,
  readLogs,
} from '@/lib/storage/json-storage';
import { testEncryption } from '@/lib/storage/crypto';
import { Connection, OAuthToken, Tool, LogEntry } from '@/lib/mcp/types';

/**
 * Test storage API route
 * Tests CRUD operations for connections, auth tokens, capabilities, and logs
 */
export async function GET() {
  const results: Record<string, any> = {
    encryption: { tested: false, passed: false },
    connections: { tested: false, passed: false },
    authTokens: { tested: false, passed: false },
    capabilities: { tested: false, passed: false },
    logs: { tested: false, passed: false },
    overall: false,
  };

  try {
    // Test 1: Encryption
    results.encryption.tested = true;
    results.encryption.passed = testEncryption();
    if (!results.encryption.passed) {
      results.encryption.error = 'Encryption test failed - check ENCRYPTION_SECRET';
    }

    // Test 2: Connections CRUD
    results.connections.tested = true;
    const testConnectionId = `test_${uuidv4()}`;
    const testConnection: Connection = {
      id: testConnectionId,
      provider: 'tally',
      name: 'Test Connection',
      workspace: 'Test Workspace',
      mcpEndpoint: 'https://api.tally.so/mcp',
      status: 'connected',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    // Save connection
    let existingConnections = await loadConnections();
    existingConnections.push(testConnection);
    await saveConnections(existingConnections);

    // Load and verify
    const loadedConnections = await loadConnections();
    const foundConnection = loadedConnections.find(c => c.id === testConnectionId);
    results.connections.passed = foundConnection !== undefined;
    results.connections.connectionId = testConnectionId;

    // Cleanup - remove test connection
    existingConnections = loadedConnections.filter(c => c.id !== testConnectionId);
    await saveConnections(existingConnections);

    // Test 3: Auth Tokens CRUD
    results.authTokens.tested = true;
    const testToken: OAuthToken = {
      accessToken: 'test_access_token_' + Date.now(),
      refreshToken: 'test_refresh_token_' + Date.now(),
      expiresAt: Date.now() + 3600000,
      tokenType: 'Bearer',
      scope: 'mcp',
    };

    // Test credentials
    const testClientId = 'test_client_' + uuidv4();
    const testClientSecret = 'test_secret_' + Date.now();

    // Save token with credentials
    await saveAuthToken(testConnectionId, testToken, testClientId, testClientSecret);

    // Load and verify
    const loadedToken = await loadAuthToken(testConnectionId);
    results.authTokens.passed = 
      loadedToken !== null &&
      loadedToken.accessToken === testToken.accessToken &&
      loadedToken.refreshToken === testToken.refreshToken;

    // Cleanup - delete test token
    await deleteAuthToken(testConnectionId);

    // Verify deletion
    const deletedToken = await loadAuthToken(testConnectionId);
    results.authTokens.deletionWorked = deletedToken === null;

    // Test 4: Capabilities CRUD
    results.capabilities.tested = true;
    const testTools: Tool[] = [
      {
        name: 'test_tool',
        description: 'A test tool',
        inputSchema: {
          type: 'object',
          properties: {
            param1: { type: 'string' },
          },
        },
      },
    ];

    // Save capabilities
    await saveCapabilities(testConnectionId, testTools);

    // Load and verify
    const loadedTools = await loadCapabilities(testConnectionId);
    results.capabilities.passed = 
      loadedTools !== null &&
      loadedTools.length === testTools.length &&
      loadedTools[0].name === testTools[0].name;

    // Cleanup - delete capabilities
    await deleteCapabilities(testConnectionId);

    // Test 5: Logging
    results.logs.tested = true;
    const testLog: LogEntry = {
      timestamp: new Date().toISOString(),
      connectionId: testConnectionId,
      toolName: 'test_tool',
      duration: 123,
      success: true,
    };

    // Append log
    await appendLog(testLog);

    // Read logs
    const logs = await readLogs(10);
    results.logs.passed = logs.length > 0;
    results.logs.count = logs.length;

    // Overall result
    results.overall = 
      results.encryption.passed &&
      results.connections.passed &&
      results.authTokens.passed &&
      results.authTokens.deletionWorked &&
      results.capabilities.passed &&
      results.logs.passed;

    return NextResponse.json({
      success: results.overall,
      message: results.overall 
        ? 'All storage tests passed!' 
        : 'Some storage tests failed',
      results,
    });

  } catch (error) {
    return NextResponse.json({
      success: false,
      message: 'Storage tests failed with error',
      error: error instanceof Error ? error.message : 'Unknown error',
      results,
    }, { status: 500 });
  }
}
