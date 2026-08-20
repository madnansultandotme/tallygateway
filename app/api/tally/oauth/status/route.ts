import { NextResponse } from 'next/server';

/**
 * OAuth status endpoint
 * Returns OAuth configuration status for the gateway
 */
export async function GET() {
  const appUrl = process.env.NEXT_PUBLIC_APP_URL;
  const encryptionSecret = process.env.ENCRYPTION_SECRET;
  const oauthUrl = process.env.TALLY_MCP_OAUTH_URL;
  const tokenUrl = process.env.TALLY_MCP_TOKEN_URL;

  return NextResponse.json({
    configured: !!appUrl && !!encryptionSecret,
    appUrl: appUrl || null,
    encryptionConfigured: !!encryptionSecret,
    oauthUrlConfigured: !!oauthUrl,
    tokenUrlConfigured: !!tokenUrl,
    credentialGenerationMode: 'dynamic', // Credentials are generated per connection
  });
}
