'use client';

/**
 * OAuth Test Page
 * Allows testing the Tally OAuth flow with dynamic credential generation
 */

import { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';

export default function TestOAuthPage() {
  const searchParams = useSearchParams();
  const [config, setConfig] = useState<{
    configured: boolean;
    appUrl: string | null;
    encryptionConfigured: boolean;
    oauthUrlConfigured: boolean;
    tokenUrlConfigured: boolean;
    credentialGenerationMode: string;
  } | null>(null);

  useEffect(() => {
    // Check OAuth configuration
    fetch('/api/tally/oauth/status')
      .then(res => res.json())
      .then(data => setConfig(data))
      .catch(console.error);
  }, []);

  // Check for OAuth callback parameters
  const success = searchParams.get('success');
  const error = searchParams.get('error');
  const errorDescription = searchParams.get('error_description');
  const connectionId = searchParams.get('connection_id');

  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-black p-8">
      <div className="max-w-2xl mx-auto">
        <h1 className="text-3xl font-bold mb-8 text-zinc-900 dark:text-zinc-50">
          OAuth Test Page
        </h1>

        {/* OAuth Status Messages */}
        {success && (
          <div className="mb-6 p-4 bg-green-50 dark:bg-green-900/20 rounded-lg border border-green-200 dark:border-green-800">
            <h3 className="font-semibold text-green-800 dark:text-green-200 mb-2">
              ✓ Connection Successful!
            </h3>
            <p className="text-green-700 dark:text-green-300 text-sm">
              Successfully connected to Tally MCP server with dynamically generated credentials.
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
            <h3 className="font-semibold text-red-800 dark:text-red-200 mb-2">
              ✗ OAuth Error
            </h3>
            <p className="text-red-700 dark:text-red-300 text-sm">
              Error: {error}
            </p>
            {errorDescription && (
              <p className="text-red-700 dark:text-red-300 text-sm mt-1">
                {errorDescription}
              </p>
            )}
          </div>
        )}

        {/* Configuration Status */}
        <div className="bg-white dark:bg-zinc-900 rounded-lg shadow p-6 mb-6">
          <h2 className="text-xl font-semibold mb-4 text-zinc-900 dark:text-zinc-50">
            OAuth Configuration Status
          </h2>

          {config ? (
            <div className="space-y-4">
              <div className="p-4 bg-blue-50 dark:bg-blue-900/20 rounded-lg border border-blue-200 dark:border-blue-800">
                <h3 className="font-semibold text-blue-800 dark:text-blue-200 mb-2">
                  🔐 Dynamic Credential Generation
                </h3>
                <p className="text-blue-700 dark:text-blue-300 text-sm">
                  This gateway automatically generates unique OAuth credentials for each connection.
                  No manual OAuth app registration required!
                </p>
              </div>

              <div className="space-y-3">
                <ConfigItem
                  label="Encryption Secret"
                  configured={config.encryptionConfigured}
                  envVar="ENCRYPTION_SECRET"
                  description="Required to encrypt stored credentials"
                />
                <ConfigItem
                  label="Application URL"
                  configured={!!config.appUrl}
                  envVar="NEXT_PUBLIC_APP_URL"
                  description="OAuth callback URL base"
                  value={config.appUrl}
                />
                <ConfigItem
                  label="OAuth Authorization URL"
                  configured={config.oauthUrlConfigured}
                  envVar="TALLY_MCP_OAUTH_URL"
                  description="Tally's OAuth endpoint"
                />
                <ConfigItem
                  label="OAuth Token URL"
                  configured={config.tokenUrlConfigured}
                  envVar="TALLY_MCP_TOKEN_URL"
                  description="Token exchange endpoint"
                />
              </div>
            </div>
          ) : (
            <p className="text-zinc-600 dark:text-zinc-400">Loading configuration...</p>
          )}
        </div>

        {/* OAuth Test Button */}
        <div className="bg-white dark:bg-zinc-900 rounded-lg shadow p-6 mb-6">
          <h2 className="text-xl font-semibold mb-4 text-zinc-900 dark:text-zinc-50">
            Test OAuth Flow
          </h2>

          {config?.configured ? (
            <div>
              <p className="text-zinc-600 dark:text-zinc-400 mb-4">
                Click the button below to initiate the OAuth flow. The gateway will:
              </p>
              <ol className="text-sm text-zinc-600 dark:text-zinc-400 list-decimal list-inside space-y-1 mb-4">
                <li>Generate unique OAuth credentials for this connection</li>
                <li>Redirect you to Tally's authorization page</li>
                <li>Exchange the authorization code for access tokens</li>
                <li>Store encrypted credentials for this connection</li>
              </ol>
              <a
                href="/api/tally/oauth/start"
                className="inline-block px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
              >
                Connect New Tally Account
              </a>
            </div>
          ) : (
            <div className="p-4 bg-yellow-50 dark:bg-yellow-900/20 rounded-lg border border-yellow-200 dark:border-yellow-800">
              <p className="text-yellow-800 dark:text-yellow-200 font-medium mb-2">
                ⚠️ Configuration Required
              </p>
              <p className="text-yellow-700 dark:text-yellow-300 text-sm mb-3">
                Please complete the gateway configuration before testing:
              </p>
              <ol className="text-sm text-yellow-700 dark:text-yellow-300 list-decimal list-inside space-y-1">
                <li>Set <code className="bg-yellow-100 dark:bg-yellow-900 px-1 rounded">ENCRYPTION_SECRET</code> in .env.local</li>
                <li>Set <code className="bg-yellow-100 dark:bg-yellow-900 px-1 rounded">NEXT_PUBLIC_APP_URL</code> in .env.local</li>
                <li>Optionally configure OAuth URLs (defaults are provided)</li>
                <li>Restart the development server</li>
              </ol>
              <p className="text-yellow-700 dark:text-yellow-300 text-sm mt-3">
                See <code className="bg-yellow-100 dark:bg-yellow-900 px-1 rounded">docs/TALLY_OAUTH_SETUP.md</code> for detailed setup instructions.
              </p>
            </div>
          )}
        </div>

        {/* How It Works */}
        <div className="bg-white dark:bg-zinc-900 rounded-lg shadow p-6 mb-6">
          <h2 className="text-xl font-semibold mb-3 text-zinc-900 dark:text-zinc-50">
            How Dynamic Credentials Work
          </h2>
          <div className="space-y-3 text-sm text-zinc-600 dark:text-zinc-400">
            <div className="flex items-start gap-3">
              <span className="flex-shrink-0 w-6 h-6 bg-blue-100 dark:bg-blue-900 text-blue-600 dark:text-blue-300 rounded-full flex items-center justify-center font-semibold text-xs">1</span>
              <p><strong className="text-zinc-900 dark:text-zinc-50">Unique Credentials:</strong> Each connection gets its own Client ID and Client Secret (UUID-based)</p>
            </div>
            <div className="flex items-start gap-3">
              <span className="flex-shrink-0 w-6 h-6 bg-blue-100 dark:bg-blue-900 text-blue-600 dark:text-blue-300 rounded-full flex items-center justify-center font-semibold text-xs">2</span>
              <p><strong className="text-zinc-900 dark:text-zinc-50">Isolated Auth:</strong> Each Tally account has completely separate credentials and tokens</p>
            </div>
            <div className="flex items-start gap-3">
              <span className="flex-shrink-0 w-6 h-6 bg-blue-100 dark:bg-blue-900 text-blue-600 dark:text-blue-300 rounded-full flex items-center justify-center font-semibold text-xs">3</span>
              <p><strong className="text-zinc-900 dark:text-zinc-50">Encrypted Storage:</strong> Credentials and tokens are encrypted with your ENCRYPTION_SECRET</p>
            </div>
            <div className="flex items-start gap-3">
              <span className="flex-shrink-0 w-6 h-6 bg-blue-100 dark:bg-blue-900 text-blue-600 dark:text-blue-300 rounded-full flex items-center justify-center font-semibold text-xs">4</span>
              <p><strong className="text-zinc-900 dark:text-zinc-50">Auto Refresh:</strong> Tokens are automatically refreshed using stored credentials</p>
            </div>
          </div>
        </div>

        {/* Documentation Link */}
        <div className="bg-white dark:bg-zinc-900 rounded-lg shadow p-6">
          <h2 className="text-xl font-semibold mb-3 text-zinc-900 dark:text-zinc-50">
            Documentation
          </h2>
          <div className="space-y-2">
            <a
              href="/docs/TALLY_OAUTH_SETUP.md"
              target="_blank"
              rel="noopener noreferrer"
              className="block text-blue-600 dark:text-blue-400 hover:underline text-sm"
            >
              📖 OAuth Setup Guide →
            </a>
            <a
              href="/docs/OAUTH_LOGGING.md"
              target="_blank"
              rel="noopener noreferrer"
              className="block text-blue-600 dark:text-blue-400 hover:underline text-sm"
            >
              📊 OAuth Logging Documentation →
            </a>
          </div>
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

function ConfigItem({
  label,
  configured,
  envVar,
  description,
  value,
}: {
  label: string;
  configured: boolean;
  envVar: string;
  description?: string;
  value?: string | null;
}) {
  return (
    <div className="flex items-center justify-between p-3 rounded border border-zinc-200 dark:border-zinc-800">
      <div className="flex-1">
        <h3 className="font-medium text-zinc-900 dark:text-zinc-50">{label}</h3>
        <p className="text-xs text-zinc-500 dark:text-zinc-500">{envVar}</p>
        {description && (
          <p className="text-xs text-zinc-400 dark:text-zinc-600 mt-1">{description}</p>
        )}
        {value && configured && (
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 font-mono">{value}</p>
        )}
      </div>
      <div className="ml-4">
        {configured ? (
          <span className="text-green-600 dark:text-green-400 text-sm font-medium">✓ Configured</span>
        ) : (
          <span className="text-red-600 dark:text-red-400 text-sm font-medium">✗ Missing</span>
        )}
      </div>
    </div>
  );
}
