'use client';

/**
 * Test page to verify project setup
 * This page tests that types are properly imported and accessible
 */

import { useState, useEffect } from 'react';

export default function TestSetupPage() {
  const [setupStatus, setSetupStatus] = useState<{
    types: boolean;
    directories: boolean;
    dependencies: boolean;
  }>({
    types: false,
    directories: false,
    dependencies: false,
  });

  useEffect(() => {
    // Test that we can import types (this will fail at build time if types are broken)
    const testTypes = async () => {
      try {
        // Dynamic import to test module resolution
        await import('@/lib/mcp/types');
        await import('@/lib/mcp/client');
        setSetupStatus(prev => ({ ...prev, types: true }));
      } catch (error) {
        console.error('Type import failed:', error);
      }
    };

    // Test that data directories exist
    const testDirectories = async () => {
      try {
        const response = await fetch('/api/test-setup');
        const data = await response.json();
        setSetupStatus(prev => ({ 
          ...prev, 
          directories: data.directoriesExist 
        }));
      } catch (error) {
        console.error('Directory test failed:', error);
      }
    };

    // Test that MCP dependencies are installed
    const testDependencies = async () => {
      try {
        // Try to import MCP client to verify it's installed
        await import('@modelcontextprotocol/client');
        await import('@modelcontextprotocol/server');
        setSetupStatus(prev => ({ ...prev, dependencies: true }));
      } catch (error) {
        console.error('Dependency test failed:', error);
      }
    };

    testTypes();
    testDirectories();
    testDependencies();
  }, []);

  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-black p-8">
      <div className="max-w-2xl mx-auto">
        <h1 className="text-3xl font-bold mb-8 text-zinc-900 dark:text-zinc-50">
          Setup Test Page
        </h1>

        <div className="bg-white dark:bg-zinc-900 rounded-lg shadow p-6 space-y-4">
          <h2 className="text-xl font-semibold mb-4 text-zinc-900 dark:text-zinc-50">
            Project Setup Status
          </h2>

          <SetupItem
            label="TypeScript Types"
            status={setupStatus.types}
            description="Core type definitions loaded successfully"
          />

          <SetupItem
            label="Data Directories"
            status={setupStatus.directories}
            description="JSON storage directories created"
          />

          <SetupItem
            label="MCP Dependencies"
            status={setupStatus.dependencies}
            description="@modelcontextprotocol packages installed"
          />

          {setupStatus.types && setupStatus.directories && setupStatus.dependencies && (
            <div className="mt-6 p-4 bg-green-50 dark:bg-green-900/20 rounded-lg">
              <p className="text-green-800 dark:text-green-200 font-semibold">
                ✅ All checks passed! Project setup is complete.
              </p>
              <p className="text-green-700 dark:text-green-300 text-sm mt-2">
                Ready to proceed with Task 2: JSON Storage Layer
              </p>
            </div>
          )}
        </div>

        <div className="mt-6">
          <a
            href="/"
            className="text-blue-600 dark:text-blue-400 hover:underline"
          >
            ← Back to Dashboard
          </a>
        </div>
      </div>
    </div>
  );
}

function SetupItem({
  label,
  status,
  description,
}: {
  label: string;
  status: boolean;
  description: string;
}) {
  return (
    <div className="flex items-start gap-3 p-3 rounded border border-zinc-200 dark:border-zinc-800">
      <div className="flex-shrink-0 mt-1">
        {status ? (
          <span className="text-green-500 text-xl">✓</span>
        ) : (
          <span className="text-zinc-400 text-xl">○</span>
        )}
      </div>
      <div className="flex-1">
        <h3 className="font-medium text-zinc-900 dark:text-zinc-50">{label}</h3>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">{description}</p>
      </div>
    </div>
  );
}
