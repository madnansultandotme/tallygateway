'use client';

/**
 * Tools Debug Page
 * Displays all discovered tools across all connections
 */

import { useEffect, useState } from 'react';

interface ToolWithConnection {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  connectionId: string;
  connectionName: string;
}

interface ToolStats {
  totalConnections: number;
  totalTools: number;
  toolsByConnection: Record<string, number>;
  uniqueToolNames: number;
}

export default function DebugToolsPage() {
  const [tools, setTools] = useState<ToolWithConnection[]>([]);
  const [stats, setStats] = useState<ToolStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedConnection, setSelectedConnection] = useState<string>('all');
  const [expandedTool, setExpandedTool] = useState<string | null>(null);

  useEffect(() => {
    loadTools();
  }, []);

  const loadTools = async () => {
    try {
      setLoading(true);
      setError(null);

      const response = await fetch('/api/debug/tools');
      const data = await response.json();

      if (data.success) {
        setTools(data.tools);
        setStats(data.stats);
      } else {
        setError(data.error || 'Failed to load tools');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load tools');
    } finally {
      setLoading(false);
    }
  };

  const refreshTools = async (connectionId?: string) => {
    try {
      const url = connectionId 
        ? `/api/connections/${connectionId}/refresh`
        : '/api/debug/tools/refresh';
      
      const response = await fetch(url, { method: 'POST' });
      const data = await response.json();

      if (data.success) {
        await loadTools();
      } else {
        setError(data.error || 'Failed to refresh tools');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to refresh tools');
    }
  };

  // Filter tools
  const filteredTools = tools.filter(tool => {
    const matchesSearch = searchQuery === '' || 
      tool.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      tool.description.toLowerCase().includes(searchQuery.toLowerCase());
    
    const matchesConnection = selectedConnection === 'all' || 
      tool.connectionId === selectedConnection;

    return matchesSearch && matchesConnection;
  });

  // Get unique connections
  const connections = Array.from(new Set(tools.map(t => t.connectionId)));

  if (loading) {
    return (
      <div className="min-h-screen bg-zinc-50 dark:bg-black p-8">
        <div className="max-w-6xl mx-auto">
          <p className="text-zinc-600 dark:text-zinc-400">Loading tools...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-black p-8">
      <div className="max-w-6xl mx-auto">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-zinc-900 dark:text-zinc-50 mb-2">
            Tool Registry
          </h1>
          <p className="text-zinc-600 dark:text-zinc-400">
            All discovered tools across all Tally MCP connections
          </p>
        </div>

        {error && (
          <div className="mb-6 p-4 bg-red-50 dark:bg-red-900/20 rounded-lg border border-red-200 dark:border-red-800">
            <p className="text-red-800 dark:text-red-200">{error}</p>
          </div>
        )}

        {/* Stats */}
        {stats && (
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
            <StatCard label="Connections" value={stats.totalConnections} />
            <StatCard label="Total Tools" value={stats.totalTools} />
            <StatCard label="Unique Tool Names" value={stats.uniqueToolNames} />
            <StatCard 
              label="Avg per Connection" 
              value={stats.totalConnections > 0 ? Math.round(stats.totalTools / stats.totalConnections) : 0} 
            />
          </div>
        )}

        {/* Filters and Actions */}
        <div className="bg-white dark:bg-zinc-900 rounded-lg shadow p-6 mb-6">
          <div className="flex flex-col md:flex-row gap-4">
            <div className="flex-1">
              <input
                type="text"
                placeholder="Search tools..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full px-4 py-2 border border-zinc-300 dark:border-zinc-700 rounded-lg bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-50"
              />
            </div>
            <div>
              <select
                value={selectedConnection}
                onChange={(e) => setSelectedConnection(e.target.value)}
                className="px-4 py-2 border border-zinc-300 dark:border-zinc-700 rounded-lg bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-50"
              >
                <option value="all">All Connections</option>
                {connections.map(connId => {
                  const tool = tools.find(t => t.connectionId === connId);
                  return (
                    <option key={connId} value={connId}>
                      {tool?.connectionName || connId}
                    </option>
                  );
                })}
              </select>
            </div>
            <div>
              <button
                onClick={() => refreshTools()}
                className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
              >
                Refresh All
              </button>
            </div>
          </div>
        </div>

        {/* Tools List */}
        {filteredTools.length === 0 ? (
          <div className="bg-white dark:bg-zinc-900 rounded-lg shadow p-8 text-center">
            <p className="text-zinc-600 dark:text-zinc-400">
              {tools.length === 0 
                ? 'No tools discovered yet. Connect a Tally account to discover tools.'
                : 'No tools match your filters.'}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredTools.map((tool, index) => (
              <ToolCard
                key={`${tool.connectionId}-${tool.name}-${index}`}
                tool={tool}
                isExpanded={expandedTool === `${tool.connectionId}-${tool.name}`}
                onToggleExpand={() => {
                  setExpandedTool(
                    expandedTool === `${tool.connectionId}-${tool.name}` 
                      ? null 
                      : `${tool.connectionId}-${tool.name}`
                  );
                }}
              />
            ))}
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

function StatCard({ label, value }: { label: string; value: number }) {
  return (
    <div className="bg-white dark:bg-zinc-900 rounded-lg shadow p-4">
      <p className="text-sm text-zinc-600 dark:text-zinc-400 mb-1">{label}</p>
      <p className="text-2xl font-bold text-zinc-900 dark:text-zinc-50">{value}</p>
    </div>
  );
}

function ToolCard({
  tool,
  isExpanded,
  onToggleExpand,
}: {
  tool: ToolWithConnection;
  isExpanded: boolean;
  onToggleExpand: () => void;
}) {
  return (
    <div className="bg-white dark:bg-zinc-900 rounded-lg shadow overflow-hidden">
      <div
        className="p-4 cursor-pointer hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors"
        onClick={onToggleExpand}
      >
        <div className="flex items-start justify-between">
          <div className="flex-1">
            <div className="flex items-center gap-3 mb-2">
              <h3 className="font-mono font-semibold text-zinc-900 dark:text-zinc-50">
                {tool.name}
              </h3>
              <span className="text-xs px-2 py-1 bg-blue-100 dark:bg-blue-900/30 text-blue-800 dark:text-blue-200 rounded">
                {tool.connectionName}
              </span>
            </div>
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              {tool.description || 'No description available'}
            </p>
          </div>
          <div className="ml-4">
            <span className="text-zinc-400 dark:text-zinc-600">
              {isExpanded ? '▼' : '▶'}
            </span>
          </div>
        </div>
      </div>

      {isExpanded && (
        <div className="border-t border-zinc-200 dark:border-zinc-800 p-4 bg-zinc-50 dark:bg-zinc-950">
          <h4 className="font-semibold text-sm text-zinc-900 dark:text-zinc-50 mb-2">
            Input Schema
          </h4>
          <pre className="text-xs bg-zinc-900 dark:bg-black text-zinc-100 p-3 rounded overflow-x-auto">
            {JSON.stringify(tool.inputSchema, null, 2)}
          </pre>
          <div className="mt-3 text-xs text-zinc-500 dark:text-zinc-500">
            Connection ID: <code>{tool.connectionId}</code>
          </div>
        </div>
      )}
    </div>
  );
}
