# Tally MCP OAuth Setup Guide

This guide explains how to obtain OAuth credentials from Tally to connect your Tally MCP Gateway.

## Overview

Tally's MCP (Model Context Protocol) uses OAuth 2.1 with PKCE (Proof Key for Code Exchange) for secure authentication. The gateway dynamically generates unique OAuth credentials for each connection, ensuring isolated authentication per Tally account.

## Prerequisites

- A Tally account (sign up at [tally.so](https://tally.so))
- The gateway application running (handles OAuth registration automatically)

## How OAuth Works in This Gateway

### Dynamic Credential Generation

Unlike traditional OAuth setups where you manually register an application, this gateway **dynamically generates unique OAuth credentials** for each Tally connection:

1. **Unique Client ID per Connection**: Each time you connect a new Tally account, the gateway generates a unique Client ID (e.g., `daaa58f0-910b-43d0-9db6-2b04e7affd37`)

2. **Connection-Specific Storage**: OAuth credentials are stored per connection in `data/auth/` with encrypted access tokens

3. **No Manual Registration**: You don't need to visit Tally's developer portal or manually create OAuth apps

4. **Isolated Authentication**: Each Tally account connection is completely isolated with its own credentials

### Required Environment Variables

Only these variables are needed in `.env.local`:

```bash
# Application URL (change for production)
NEXT_PUBLIC_APP_URL=http://localhost:3000

# Generate a random 32+ character string for token encryption
ENCRYPTION_SECRET=your_random_32_character_secret_here

# MCP Endpoint
NEXT_PUBLIC_MCP_ENDPOINT=http://localhost:3000/api/mcp
```

**Note:** Client credentials (Client ID, Client Secret) are NOT stored in `.env` as they are dynamically generated per connection.

## Generating the Encryption Secret

**Using OpenSSL:**
```bash
openssl rand -base64 32
```

**Using Node.js:**
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

**Using PowerShell:**
```powershell
[Convert]::ToBase64String((1..32 | ForEach-Object { Get-Random -Minimum 0 -Maximum 256 }))
```

## OAuth Flow

The OAuth flow in this gateway works as follows:

1. **User Initiates Connection**: Click "Connect Tally" in the gateway UI
2. **Dynamic Credential Generation**: Gateway generates unique Client ID and Client Secret for this connection
3. **Authorization Request**: Gateway redirects to Tally's OAuth authorization page with the generated credentials
4. **User Authorization**: User authorizes the application in Tally
5. **Callback with Code**: Tally redirects back to the gateway with an authorization code
6. **Token Exchange**: Gateway exchanges the code for access and refresh tokens using PKCE
7. **Encrypted Storage**: Tokens are encrypted and stored in `data/auth/{connectionId}.json`
8. **Connection Established**: MCP connection is established to Tally's server with the obtained tokens

### Where Credentials are Stored

- **Per-Connection Auth Data**: `data/auth/{connectionId}.json` (encrypted)
  - Client ID (dynamically generated)
  - Client Secret (dynamically generated)
  - Access Token (encrypted)
  - Refresh Token (encrypted)
  - Token expiry information

- **Connection Metadata**: `data/connections.json`
  - Connection ID
  - Connection name
  - Status
  - Creation timestamp

## Security Notes

- **Never commit your `.env.local` file** - it contains the encryption secret
- **Dynamic Credentials are Secure** - each connection has isolated credentials stored encrypted
- **Encryption Secret Protection** - keep `ENCRYPTION_SECRET` secure, it protects all OAuth tokens
- **Use HTTPS in production** - OAuth requires HTTPS for redirect URIs (except localhost)
- **Automatic Credential Rotation** - regenerating a connection creates new credentials
- **Use a strong encryption secret** - at least 32 characters, randomly generated
- **File System Permissions** - ensure `data/auth/` directory has appropriate permissions (not world-readable)

## Troubleshooting

### "OAuth not configured" error

**Solution:** Ensure `ENCRYPTION_SECRET` is set in `.env.local` and the gateway can generate credentials dynamically

### "Invalid redirect URI" error

**Solution:** Ensure the redirect URI matches your application URL:
- For development: `http://localhost:3000/api/tally/oauth/callback`
- For production: `https://your-domain.com/api/tally/oauth/callback`
- Update `NEXT_PUBLIC_APP_URL` in `.env.local` accordingly

### "Connection data not found" error

**Solution:**
- Check that the `data/auth/` directory exists and is writable
- Verify that the connection exists in `data/connections.json`
- Ensure the gateway has proper file system permissions

### "Token exchange failed" error

**Solution:**
- Verify the `ENCRYPTION_SECRET` is correctly set
- Check that the dynamically generated credentials are valid
- Ensure you're using the correct token endpoint URL in the code
- Check `data/logs/requests.jsonl` for detailed error information

## Testing the Connection

After setting up the environment:

1. Ensure `ENCRYPTION_SECRET` is set in `.env.local`
2. Start the development server: `npm run dev`
3. Visit http://localhost:3000
4. Click "Connect Tally"
5. The gateway automatically generates OAuth credentials
6. Authorize the application when prompted by Tally
7. You should be redirected back with a success message
8. The connection appears in your connections list

## Production Deployment

For production:

1. Update `NEXT_PUBLIC_APP_URL` to your production domain (e.g., `https://your-domain.com`)
2. Ensure the redirect URI will be `https://your-domain.com/api/tally/oauth/callback`
3. Use environment variables (not `.env.local`) for the encryption secret
4. Ensure HTTPS is enabled for your domain
5. Consider using a secrets manager (AWS Secrets Manager, Azure Key Vault, etc.) for `ENCRYPTION_SECRET`
6. Set appropriate file permissions on the `data/` directory
7. Ensure the `data/auth/` directory is not publicly accessible via web server

## Additional Resources

- [Tally MCP Documentation](https://tally.so/help/mcp-server)
- [OAuth 2.1 Specification](https://datatracker.ietf.org/doc/html/draft-ietf-oauth-v2-1)
- [PKCE Specification (RFC 7636)](https://datatracker.ietf.org/doc/html/rfc7636)
- [MCP Protocol Documentation](https://modelcontextprotocol.io)

## Support

If you need help with OAuth setup:

- **Tally Support:** support@tally.so
- **Gateway Issues:** Open an issue on the project repository
- **MCP Questions:** Refer to the MCP documentation at modelcontextprotocol.io
