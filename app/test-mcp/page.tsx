'use client';

/**
 * MCP Gateway Test Page
 * Test the unified MCP server endpoint
 */

import { useState } from 'react';

export default function TestMcpPage() {
  const [response, setResponse] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const testEndpoint = async (method: string, params: any = {}) => {
    setLoading(true);
    setError(null);
    
    try {
      const response = await fetch('/mcp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: Date.now(),
          method,
          params,
        }),
      });

      const data = await response.json();
      setResponse(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unknown error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-black p-8">
      <div className="max-w-4xl mx-auto">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-zinc-900 dark:text-zinc-50 mb-2">
            MCP Gateway Test
          </h1>
          <p className="text-zinc-600 dark:text-zinc-400">
            Test the unified MCP server at <code className="px-2 py-1 bg-zinc-200 dark:bg-zinc-800 rounded">http://localhost:3000/mcp</code>
          </p>
        </div>

        {error && (
          <div className="mb-6 p-4 bg-red-50 dark:bg-red-900/20 rounded-lg border border-red-200 dark:border-red-800">
            <p className="text-red-800 dark:text-red-200">{error}</p>
          </div>
        )}

        <div className="bg-white dark:bg-zinc-900 rounded-lg shadow p-6 mb-6">
          <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-50 mb-4">
            Test Methods
          </h2>
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <button
              onClick={() => testEndpoint('initialize', {
                protocolVersion: '2024-11-05',
                capabilities: {},
                clientInfo: { name: 'test-client', version: '1.0.0' }
              })}
              disabled={loading}
              className="px-4 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 text-left"
            >
              <div className="font-semibold">Initialize</div>
              <div className="text-sm opacity-80">Connect to MCP server</div>
            </button>

            <button
              onClick={() => testEndpoint('tools/list', {})}
              disabled={loading}
              className="px-4 py-3 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50 text-left"
            >
              <div className="font-semibold">List Tools</div>
              <div className="text-sm opacity-80">Get all available tools</div>
            </button>

            <button
              onClick={() => testEndpoint('tools/call', {
                name: 'list_workspaces',
                arguments: {}
              })}
              disabled={loading}
              className="px-4 py-3 bg-purple-600 text-white rounded-lg hover:bg-purple-700 disabled:opacity-50 text-left"
            >
              <div className="font-semibold">List Workspaces</div>
              <div className="text-sm opacity-80">Call list_workspaces tool</div>
            </button>

            <button
              onClick={() => testEndpoint('tools/call', {
                name: 'search_documentation',
                arguments: { query: 'how to create a form' }
              })}
              disabled={loading}
              className="px-4 py-3 bg-orange-600 text-white rounded-lg hover:bg-orange-700 disabled:opacity-50 text-left"
            >
              <div className="font-semibold">Search Docs</div>
              <div className="text-sm opacity-80">Search Tally documentation</div>
            </button>
          </div>
        </div>

        {response && (
          <div className="bg-white dark:bg-zinc-900 rounded-lg shadow p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-50">
                Response
              </h2>
              <button
                onClick={() => setResponse(null)}
                className="text-sm text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-50"
              >
                Clear
              </button>
            </div>
            
            <div className="relative">
              {response.error ? (
                <div className="p-4 bg-red-50 dark:bg-red-900/20 rounded border border-red-200 dark:border-red-800">
                  <p className="font-semibold text-red-800 dark:text-red-200 mb-2">Error</p>
                  <pre className="text-sm text-red-700 dark:text-red-300 whitespace-pre-wrap">
                    {JSON.stringify(response.error, null, 2)}
                  </pre>
                </div>
              ) : (
                <pre className="p-4 bg-zinc-900 dark:bg-black text-zinc-100 rounded text-sm overflow-x-auto">
                  {JSON.stringify(response, null, 2)}
                </pre>
              )}
            </div>
          </div>
        )}

        <div className="mt-6 p-4 bg-blue-50 dark:bg-blue-900/20 rounded-lg border border-blue-200 dark:border-blue-800">
          <p className="text-sm text-blue-800 dark:text-blue-200">
            <strong>Tip:</strong> You can also test this endpoint using cURL or any MCP client. 
            See <a href="/docs/MCP_GATEWAY_USAGE.md" className="underline">MCP_GATEWAY_USAGE.md</a> for examples.
          </p>
        </div>

        <div className="mt-6">
          <a href="/" className="text-blue-600 dark:text-blue-400 hover:underline">
            ← Back to Dashboard
          </a>
        </div>
      </div>
    </div>
  );
}
