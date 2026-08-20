'use client';

/**
 * Test page for Tally MCP Client
 * Tests the client implementation with mock data
 */

import { useState } from 'react';

interface TestResult {
  test: string;
  status: 'pending' | 'success' | 'error';
  message?: string;
  details?: any;
}

export default function TestMcpClientPage() {
  const [results, setResults] = useState<TestResult[]>([]);
  const [testing, setTesting] = useState(false);

  const runTests = async () => {
    setTesting(true);
    const testResults: TestResult[] = [];

    // Test 1: Create client instance
    const test1: TestResult = { test: 'Create TallyMcpClient instance', status: 'pending' };
    try {
      const response = await fetch('/api/test-mcp-client', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'create' }),
      });
      const data = await response.json();
      
      if (data.success) {
        test1.status = 'success';
        test1.message = 'Client instance created successfully';
      } else {
        test1.status = 'error';
        test1.message = data.error || 'Failed to create client';
      }
    } catch (error) {
      test1.status = 'error';
      test1.message = error instanceof Error ? error.message : 'Unknown error';
    }
    testResults.push(test1);
    setResults([...testResults]);

    // Test 2: Test connection (will fail without real Tally token, which is expected)
    const test2: TestResult = { test: 'Test connection to Tally MCP', status: 'pending' };
    try {
      const response = await fetch('/api/test-mcp-client', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'connect' }),
      });
      const data = await response.json();
      
      if (data.success) {
        test2.status = 'success';
        test2.message = 'Connected successfully (with real token)';
        test2.details = data.details;
      } else {
        // Expected to fail without real token
        test2.status = 'error';
        test2.message = `Expected: ${data.error} (no real token configured yet)`;
      }
    } catch (error) {
      test2.status = 'error';
      test2.message = error instanceof Error ? error.message : 'Unknown error';
    }
    testResults.push(test2);
    setResults([...testResults]);

    // Test 3: Test getStatus method
    const test3: TestResult = { test: 'Get connection status', status: 'pending' };
    try {
      const response = await fetch('/api/test-mcp-client', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'status' }),
      });
      const data = await response.json();
      
      if (data.success) {
        test3.status = 'success';
        test3.message = `Status: ${data.status}`;
      } else {
        test3.status = 'error';
        test3.message = data.error || 'Failed to get status';
      }
    } catch (error) {
      test3.status = 'error';
      test3.message = error instanceof Error ? error.message : 'Unknown error';
    }
    testResults.push(test3);
    setResults([...testResults]);

    // Test 4: Test token expiration check
    const test4: TestResult = { test: 'Check token expiration', status: 'pending' };
    try {
      const response = await fetch('/api/test-mcp-client', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'checkExpiration' }),
      });
      const data = await response.json();
      
      if (data.success) {
        test4.status = 'success';
        test4.message = `Token expired: ${data.isExpired}`;
      } else {
        test4.status = 'error';
        test4.message = data.error || 'Failed to check expiration';
      }
    } catch (error) {
      test4.status = 'error';
      test4.message = error instanceof Error ? error.message : 'Unknown error';
    }
    testResults.push(test4);
    setResults([...testResults]);

    setTesting(false);
  };

  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-black p-8">
      <div className="max-w-3xl mx-auto">
        <h1 className="text-3xl font-bold mb-8 text-zinc-900 dark:text-zinc-50">
          MCP Client Test Page
        </h1>

        <div className="bg-white dark:bg-zinc-900 rounded-lg shadow p-6 mb-6">
          <h2 className="text-xl font-semibold mb-4 text-zinc-900 dark:text-zinc-50">
            TallyMcpClient Implementation Tests
          </h2>

          <p className="text-zinc-600 dark:text-zinc-400 mb-4">
            This page tests the TallyMcpClient implementation. Tests that require a real Tally
            OAuth token are expected to fail until you connect a real Tally account.
          </p>

          <button
            onClick={runTests}
            disabled={testing}
            className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 disabled:bg-zinc-400 disabled:cursor-not-allowed"
          >
            {testing ? 'Running Tests...' : 'Run Tests'}
          </button>
        </div>

        {results.length > 0 && (
          <div className="bg-white dark:bg-zinc-900 rounded-lg shadow p-6">
            <h3 className="text-lg font-semibold mb-4 text-zinc-900 dark:text-zinc-50">
              Test Results
            </h3>

            <div className="space-y-3">
              {results.map((result, index) => (
                <TestResultCard key={index} result={result} />
              ))}
            </div>

            {results.every(r => r.status !== 'pending') && (
              <div className="mt-6 p-4 bg-blue-50 dark:bg-blue-900/20 rounded-lg">
                <p className="text-blue-800 dark:text-blue-200">
                  ℹ️ Tests completed. Connection tests are expected to fail without a real Tally
                  OAuth token. This is normal for development.
                </p>
              </div>
            )}
          </div>
        )}

        <div className="mt-6">
          <a href="/" className="text-blue-600 dark:text-blue-400 hover:underline">
            ← Back to Dashboard
          </a>
        </div>
      </div>
    </div>
  );
}

function TestResultCard({ result }: { result: TestResult }) {
  const statusColors = {
    pending: 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400',
    success: 'bg-green-100 dark:bg-green-900/30 text-green-800 dark:text-green-200',
    error: 'bg-red-100 dark:bg-red-900/30 text-red-800 dark:text-red-200',
  };

  const statusIcons = {
    pending: '⏳',
    success: '✓',
    error: '✗',
  };

  return (
    <div className={`p-4 rounded-lg ${statusColors[result.status]}`}>
      <div className="flex items-start gap-3">
        <span className="text-xl flex-shrink-0">{statusIcons[result.status]}</span>
        <div className="flex-1">
          <h4 className="font-medium">{result.test}</h4>
          {result.message && <p className="text-sm mt-1">{result.message}</p>}
          {result.details && (
            <pre className="text-xs mt-2 p-2 bg-black/5 dark:bg-white/5 rounded overflow-x-auto">
              {JSON.stringify(result.details, null, 2)}
            </pre>
          )}
        </div>
      </div>
    </div>
  );
}
