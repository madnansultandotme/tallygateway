import { NextResponse } from 'next/server';

/**
 * Test endpoint to check Tally MCP server OAuth metadata
 * GET /api/test-tally-metadata
 */
export async function GET() {
  const mcpUrl = 'https://api.tally.so/mcp';
  const results: any = {
    mcpUrl,
    tests: [],
  };

  // Test 1: Check protected resource metadata
  try {
    const metadataUrl = `${mcpUrl}/.well-known/oauth-protected-resource`;
    console.log(`Testing: ${metadataUrl}`);
    
    const response = await fetch(metadataUrl, {
      method: 'GET',
      headers: {
        'Accept': 'application/json',
      },
    });

    results.tests.push({
      name: 'OAuth Protected Resource Metadata',
      url: metadataUrl,
      status: response.status,
      statusText: response.statusText,
      headers: Object.fromEntries(response.headers.entries()),
      body: response.ok ? await response.json() : await response.text(),
    });
  } catch (error) {
    results.tests.push({
      name: 'OAuth Protected Resource Metadata',
      error: error instanceof Error ? error.message : String(error),
    });
  }

  // Test 2: Check root MCP endpoint
  try {
    console.log(`Testing: ${mcpUrl}`);
    
    const response = await fetch(mcpUrl, {
      method: 'GET',
      headers: {
        'Accept': 'application/json',
      },
    });

    results.tests.push({
      name: 'Root MCP Endpoint (GET)',
      url: mcpUrl,
      status: response.status,
      statusText: response.statusText,
      headers: Object.fromEntries(response.headers.entries()),
      body: response.ok ? await response.json() : await response.text(),
    });
  } catch (error) {
    results.tests.push({
      name: 'Root MCP Endpoint (GET)',
      error: error instanceof Error ? error.message : String(error),
    });
  }

  // Test 3: Try MCP initialize request
  try {
    console.log(`Testing MCP initialize: ${mcpUrl}`);
    
    const response = await fetch(mcpUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'initialize',
        params: {
          protocolVersion: '2024-11-05',
          capabilities: {},
          clientInfo: {
            name: 'tally-mcp-gateway',
            version: '1.0.0',
          },
        },
      }),
    });

    results.tests.push({
      name: 'MCP Initialize Request',
      url: mcpUrl,
      status: response.status,
      statusText: response.statusText,
      headers: Object.fromEntries(response.headers.entries()),
      body: response.ok ? await response.json() : await response.text(),
    });
  } catch (error) {
    results.tests.push({
      name: 'MCP Initialize Request',
      error: error instanceof Error ? error.message : String(error),
    });
  }

  return NextResponse.json(results, { status: 200 });
}
