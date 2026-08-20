'use client';

import { useState, useEffect } from 'react';
import { useSearchParams } from 'next/navigation';

interface Connection {
  id: string;
  provider: string;
  name: string;
  workspace: string;
  mcpEndpoint: string;
  status: 'connected' | 'disconnected' | 'auth_required' | 'error';
  createdAt: string;
  updatedAt: string;
}

export default function Home() {
  const searchParams = useSearchParams();
  const [connections, setConnections] = useState<Connection[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAddModal, setShowAddModal] = useState(false);
  const [mcpUrl, setMcpUrl] = useState('https://api.tally.so/mcp');
  const [connectionName, setConnectionName] = useState('');
  const [connecting, setConnecting] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');

  // Check for OAuth callback
  const success = searchParams.get('success');
  const error = searchParams.get('error');
  const connectionId = searchParams.get('connection_id');

  useEffect(() => {
    loadConnections();
  }, []);

  const loadConnections = async () => {
    try {
      const response = await fetch('/api/connections');
      const data = await response.json();
      if (data.success) {
        setConnections(data.connections);
      }
    } catch (error) {
      console.error('Failed to load connections:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    setConnecting(true);

    try {
      const response = await fetch('/api/connections', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: connectionName || 'Tally Connection',
          provider: 'tally',
          mcpEndpoint: mcpUrl,
        }),
      });

      const data = await response.json();

      if (data.requiresAuth) {
        // Redirect to OAuth flow
        window.location.href = data.authorizationUrl;
      } else if (data.success) {
        // Connection established without auth (unlikely)
        setShowAddModal(false);
        loadConnections();
      } else {
        alert(data.error || 'Failed to connect');
      }
    } catch (error) {
      console.error('Connection error:', error);
      alert('Failed to initiate connection');
    } finally {
      setConnecting(false);
    }
  };

  const handleDisconnect = async (id: string) => {
    if (!confirm('Are you sure you want to disconnect this connection?')) {
      return;
    }

    try {
      const response = await fetch(`/api/connections/${id}/disconnect`, {
        method: 'POST',
      });

      const data = await response.json();

      if (data.success) {
        loadConnections();
      } else {
        alert(data.error || 'Failed to disconnect');
      }
    } catch (error) {
      console.error('Disconnect error:', error);
      alert('Failed to disconnect connection');
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Are you sure you want to permanently delete this connection? This action cannot be undone.')) {
      return;
    }

    setDeletingId(id);

    try {
      const response = await fetch(`/api/connections/${id}`, {
        method: 'DELETE',
      });

      const data = await response.json();

      if (data.success) {
        loadConnections();
      } else {
        alert(data.error || 'Failed to delete connection');
      }
    } catch (error) {
      console.error('Delete error:', error);
      alert('Failed to delete connection');
    } finally {
      setDeletingId(null);
    }
  };

  const handleStartEdit = (id: string, currentName: string) => {
    setEditingId(id);
    setEditName(currentName);
  };

  const handleCancelEdit = () => {
    setEditingId(null);
    setEditName('');
  };

  const handleSaveEdit = async (id: string) => {
    if (!editName.trim()) {
      alert('Name cannot be empty');
      return;
    }

    try {
      const response = await fetch(`/api/connections/${id}/rename`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: editName.trim() }),
      });

      const data = await response.json();

      if (data.success) {
        loadConnections();
        setEditingId(null);
        setEditName('');
      } else {
        alert(data.error || 'Failed to rename connection');
      }
    } catch (error) {
      console.error('Rename error:', error);
      alert('Failed to rename connection');
    }
  };

  const getStatusBadge = (status: Connection['status']) => {
    const styles = {
      connected: 'bg-green-100 text-green-800 dark:bg-green-900/20 dark:text-green-300',
      disconnected: 'bg-zinc-100 text-zinc-800 dark:bg-zinc-800 dark:text-zinc-300',
      auth_required: 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/20 dark:text-yellow-300',
      error: 'bg-red-100 text-red-800 dark:bg-red-900/20 dark:text-red-300',
    };

    return (
      <span className={`px-2 py-1 rounded text-xs font-medium ${styles[status]}`}>
        {status.replace('_', ' ')}
      </span>
    );
  };

  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-black">
      <div className="max-w-6xl mx-auto p-8">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-zinc-900 dark:text-zinc-50 mb-2">
            Tally MCP Gateway
          </h1>
          <p className="text-zinc-600 dark:text-zinc-400">
            Connect to Tally's Model Context Protocol server
          </p>
        </div>

        {/* OAuth Status Messages */}
        {success && (
          <div className="mb-6 p-4 bg-green-50 dark:bg-green-900/20 rounded-lg border border-green-200 dark:border-green-800">
            <h3 className="font-semibold text-green-800 dark:text-green-200 mb-1">
              ✓ Connection Successful!
            </h3>
            <p className="text-green-700 dark:text-green-300 text-sm">
              Successfully connected to Tally MCP server.
            </p>
            {connectionId && (
              <p className="text-green-700 dark:text-green-300 text-sm mt-1">
                Connection ID: <code className="bg-green-100 dark:bg-green-900 px-1 rounded">{connectionId}</code>
              </p>
            )}
          </div>
        )}

        {error && (
          <div className="mb-6 p-4 bg-red-50 dark:bg-red-900/20 rounded-lg border border-red-200 dark:border-red-800">
            <h3 className="font-semibold text-red-800 dark:text-red-200 mb-1">
              ✗ Connection Failed
            </h3>
            <p className="text-red-700 dark:text-red-300 text-sm">
              {decodeURIComponent(error)}
            </p>
          </div>
        )}

        {/* Add Connection Button */}
        <div className="mb-6">
          <button
            onClick={() => setShowAddModal(true)}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
          >
            + Add Connection
          </button>
        </div>

        {/* Connections List */}
        <div className="bg-white dark:bg-zinc-900 rounded-lg shadow">
          <div className="p-6 border-b border-zinc-200 dark:border-zinc-800">
            <h2 className="text-xl font-semibold text-zinc-900 dark:text-zinc-50">
              Connections
            </h2>
          </div>

          {loading ? (
            <div className="p-8 text-center text-zinc-600 dark:text-zinc-400">
              Loading connections...
            </div>
          ) : connections.length === 0 ? (
            <div className="p-8 text-center">
              <p className="text-zinc-600 dark:text-zinc-400 mb-4">
                No connections yet. Add your first Tally MCP connection!
              </p>
              <button
                onClick={() => setShowAddModal(true)}
                className="text-blue-600 dark:text-blue-400 hover:underline"
              >
                Add Connection →
              </button>
            </div>
          ) : (
            <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
              {connections.map((conn) => (
                <div key={conn.id} className="p-6 hover:bg-zinc-50 dark:hover:bg-zinc-800/50 transition-colors">
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <div className="flex items-center gap-3 mb-2">
                        {editingId === conn.id ? (
                          <input
                            type="text"
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                            className="text-lg font-medium text-zinc-900 dark:text-zinc-50 bg-white dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 rounded px-2 py-1"
                            autoFocus
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') handleSaveEdit(conn.id);
                              if (e.key === 'Escape') handleCancelEdit();
                            }}
                          />
                        ) : (
                          <h3 className="text-lg font-medium text-zinc-900 dark:text-zinc-50">
                            {conn.name}
                          </h3>
                        )}
                        {getStatusBadge(conn.status)}
                      </div>
                      <p className="text-sm text-zinc-600 dark:text-zinc-400 mb-1">
                        {conn.mcpEndpoint}
                      </p>
                      <p className="text-xs text-zinc-500 dark:text-zinc-500">
                        ID: {conn.id} • Created: {new Date(conn.createdAt).toLocaleString()}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      {editingId === conn.id ? (
                        <>
                          <button
                            onClick={() => handleSaveEdit(conn.id)}
                            className="px-3 py-1.5 text-sm text-green-600 dark:text-green-400 hover:bg-green-50 dark:hover:bg-green-900/20 rounded transition-colors"
                          >
                            Save
                          </button>
                          <button
                            onClick={handleCancelEdit}
                            className="px-3 py-1.5 text-sm text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded transition-colors"
                          >
                            Cancel
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            onClick={() => handleStartEdit(conn.id, conn.name)}
                            className="px-3 py-1.5 text-sm text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded transition-colors"
                          >
                            Rename
                          </button>
                          <a
                            href={`/debug/tools?connection=${conn.id}`}
                            className="px-3 py-1.5 text-sm text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-900/20 rounded transition-colors"
                          >
                            Test Tools
                          </a>
                          {conn.status === 'connected' && (
                            <button
                              onClick={() => handleDisconnect(conn.id)}
                              className="px-3 py-1.5 text-sm text-yellow-600 dark:text-yellow-400 hover:bg-yellow-50 dark:hover:bg-yellow-900/20 rounded transition-colors"
                            >
                              Disconnect
                            </button>
                          )}
                          <button
                            onClick={() => handleDelete(conn.id)}
                            disabled={deletingId === conn.id}
                            className="px-3 py-1.5 text-sm text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 rounded transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            {deletingId === conn.id ? 'Deleting...' : 'Delete'}
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Quick Links */}
        <div className="mt-8 grid grid-cols-1 md:grid-cols-4 gap-4">
          <a
            href="/test-mcp"
            className="p-4 bg-white dark:bg-zinc-900 rounded-lg shadow hover:shadow-md transition-shadow"
          >
            <h3 className="font-semibold text-zinc-900 dark:text-zinc-50 mb-1">
              🎯 Test MCP Gateway
            </h3>
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              Test /mcp endpoint with tools
            </p>
          </a>
          <a
            href="/test-oauth"
            className="p-4 bg-white dark:bg-zinc-900 rounded-lg shadow hover:shadow-md transition-shadow"
          >
            <h3 className="font-semibold text-zinc-900 dark:text-zinc-50 mb-1">
              OAuth Test Page
            </h3>
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              Test OAuth flow manually
            </p>
          </a>
          <a
            href="/debug/tools"
            className="p-4 bg-white dark:bg-zinc-900 rounded-lg shadow hover:shadow-md transition-shadow"
          >
            <h3 className="font-semibold text-zinc-900 dark:text-zinc-50 mb-1">
              Debug Tools
            </h3>
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              Test MCP tools
            </p>
          </a>
          <a
            href="/docs/CONNECTION_FLOW.md"
            target="_blank"
            className="p-4 bg-white dark:bg-zinc-900 rounded-lg shadow hover:shadow-md transition-shadow"
          >
            <h3 className="font-semibold text-zinc-900 dark:text-zinc-50 mb-1">
              Documentation
            </h3>
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              Learn how it works
            </p>
          </a>
        </div>
      </div>

      {/* Add Connection Modal */}
      {showAddModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white dark:bg-zinc-900 rounded-lg shadow-xl max-w-md w-full p-6">
            <h2 className="text-2xl font-bold text-zinc-900 dark:text-zinc-50 mb-4">
              Add MCP Connection
            </h2>
            
            <form onSubmit={handleConnect}>
              <div className="mb-4">
                <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-2">
                  Connection Name (Optional)
                </label>
                <input
                  type="text"
                  value={connectionName}
                  onChange={(e) => setConnectionName(e.target.value)}
                  placeholder="My Tally Connection"
                  className="w-full px-3 py-2 border border-zinc-300 dark:border-zinc-700 rounded-lg bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-50"
                />
              </div>

              <div className="mb-6">
                <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-2">
                  MCP Server URL
                </label>
                <input
                  type="url"
                  value={mcpUrl}
                  onChange={(e) => setMcpUrl(e.target.value)}
                  placeholder="https://api.tally.so/mcp"
                  required
                  className="w-full px-3 py-2 border border-zinc-300 dark:border-zinc-700 rounded-lg bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-50"
                />
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                  Enter the MCP server endpoint URL
                </p>
              </div>

              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  disabled={connecting}
                  className="flex-1 px-4 py-2 border border-zinc-300 dark:border-zinc-700 rounded-lg hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={connecting}
                  className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {connecting ? 'Connecting...' : 'Connect'}
                </button>
              </div>
            </form>

            <div className="mt-4 p-3 bg-blue-50 dark:bg-blue-900/20 rounded-lg">
              <p className="text-xs text-blue-800 dark:text-blue-200">
                <strong>Note:</strong> You'll be redirected to authorize access to your Tally account.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
