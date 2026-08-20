# MCP Server Connection Flow

This document describes the standardized connection flow for the Tally MCP Gateway, following the pattern used by MCP clients like Claude Desktop.

## Overview

The gateway implements a user-friendly connection flow where users simply provide the MCP server URL, and the system handles authentication automatically.

## Standard MCP Connection Pattern

### 1. **User Initiates Connection**
User provides the MCP server URL in the UI:
```
https://api.tally.so/mcp
```

### 2. **Initial Connection Attempt**
The gateway attempts to connect to the MCP server:
```
POST https://api.tally.so/mcp
{
  "jsonrpc": "2.0",
  "method": "initialize",
  "params": {
    "protocolVersion": "2024-11-05",
    "capabilities": {},
    "clientInfo": {
      "name": "tally-mcp-gateway",
      "version": "1.0.0"
    }
  }
}
```

### 3. **Server Requires Authentication**
If the server requires OAuth, it responds with an authentication challenge:
```
HTTP 401 Unauthorized
{
  "error": {
    "code": -32000,
    "message": "Authentication required",
    "data": {
      "authType": "oauth2",
      "authorizationUrl": "https://api.tally.so/oauth/authorize",
      "tokenUrl": "https://api.tally.so/oauth/token"
    }
  }
}
```

### 4. **OAuth Flow Triggered**
The gateway automatically initiates OAuth flow:

#### Step 4a: Generate Dynamic Credentials
```javascript
const clientId = uuidv4();
const clientSecret = randomBytes(32).toString('hex');
const state = randomBytes(16).toString('hex');
const pkce = generatePKCE();
```

#### Step 4b: Redirect to Authorization
```
GET https://api.tally.so/oauth/authorize?
  response_type=code
  &client_id={clientId}
  &redirect_uri=http://localhost:3000/api/tally/oauth/callback
  &state={state}
  &scope=mcp
  &code_challenge={codeChallenge}
  &code_challenge_method=S256
```

#### Step 4c: User Authorizes
User sees Tally's authorization page and clicks "Authorize"

#### Step 4d: Token Exchange
```
POST https://api.tally.so/oauth/token
{
  "grant_type": "authorization_code",
  "code": "{authorizationCode}",
  "redirect_uri": "http://localhost:3000/api/tally/oauth/callback",
  "client_id": "{clientId}",
  "client_secret": "{clientSecret}",
  "code_verifier": "{codeVerifier}"
}

Response:
{
  "access_token": "...",
  "refresh_token": "...",
  "expires_in": 3600,
  "token_type": "Bearer"
}
```

### 5. **Retry Connection with Auth**
Gateway retries the MCP connection with the obtained token:
```
POST https://api.tally.so/mcp
Authorization: Bearer {accessToken}
{
  "jsonrpc": "2.0",
  "method": "initialize",
  "params": {
    "protocolVersion": "2024-11-05",
    "capabilities": {},
    "clientInfo": {
      "name": "tally-mcp-gateway",
      "version": "1.0.0"
    }
  }
}
```

### 6. **Connection Established**
Server responds with capabilities:
```
{
  "jsonrpc": "2.0",
  "result": {
    "protocolVersion": "2024-11-05",
    "capabilities": {
      "tools": {}
    },
    "serverInfo": {
      "name": "tally-mcp-server",
      "version": "1.0.0"
    }
  }
}
```

### 7. **Tool Discovery**
Gateway discovers available tools:
```
POST https://api.tally.so/mcp
Authorization: Bearer {accessToken}
{
  "jsonrpc": "2.0",
  "method": "tools/list"
}

Response:
{
  "jsonrpc": "2.0",
  "result": {
    "tools": [
      {
        "name": "get_forms",
        "description": "Get all Tally forms",
        "inputSchema": {...}
      },
      {
        "name": "get_responses",
        "description": "Get form responses",
        "inputSchema": {...}
      }
    ]
  }
}
```

### 8. **Connection Complete**
The connection is now ready to use!

## Implementation Flow

### Frontend Flow (UI)

```typescript
// User enters MCP server URL
const serverUrl = "https://api.tally.so/mcp";

// Call connection API
const response = await fetch('/api/connections', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    name: "My Tally Connection",
    provider: "tally",
    mcpEndpoint: serverUrl
  })
});

const result = await response.json();

if (result.requiresAuth) {
  // Redirect to OAuth flow
  window.location.href = result.authorizationUrl;
} else if (result.success) {
  // Connection established
  console.log("Connected:", result.connectionId);
}
```

### Backend Flow (API)

#### Connection Creation Endpoint

```typescript
// POST /api/connections
export async function POST(request: NextRequest) {
  const { name, provider, mcpEndpoint } = await request.json();
  
  // 1. Generate connection ID
  const connectionId = generateConnectionId();
  
  // 2. Try to connect without auth
  try {
    const testClient = new TallyMcpClient({
      connectionId,
      token: null, // No token yet
      mcpEndpoint
    });
    
    await testClient.connect();
    
    // Success! No auth required (unlikely for Tally)
    return NextResponse.json({
      success: true,
      connectionId,
      requiresAuth: false
    });
    
  } catch (error) {
    // 3. Check if error is auth-related
    if (isAuthError(error)) {
      // 4. Start OAuth flow
      const { authorizationUrl, state } = await startOAuthFlow(
        connectionId,
        mcpEndpoint
      );
      
      return NextResponse.json({
        success: false,
        requiresAuth: true,
        authorizationUrl,
        connectionId
      });
    }
    
    throw error;
  }
}
```

## User Experience Flow

### From User Perspective

1. **Add Connection**
   - User clicks "Add Connection" button
   - Selects "Tally" as provider
   - Enters server URL: `https://api.tally.so/mcp`
   - Clicks "Connect"

2. **OAuth Authorization**
   - Browser redirects to Tally's authorization page
   - User sees: "Tally MCP Gateway wants to access your Tally account"
   - User clicks "Authorize"

3. **Redirect Back**
   - Browser redirects back to gateway
   - Gateway exchanges authorization code for tokens
   - Gateway attempts MCP connection with token

4. **Connection Success**
   - User sees: "Successfully connected to Tally!"
   - Connection appears in connections list
   - Tools are discovered and cached

5. **Using the Connection**
   - User can now call tools via the gateway
   - Gateway handles token refresh automatically
   - User doesn't need to think about auth anymore

## Connection Storage Structure

### Connections File (`data/connections.json`)
```json
[
  {
    "id": "conn_abc123456789",
    "provider": "tally",
    "name": "My Tally Account",
    "workspace": "Tally Account",
    "mcpEndpoint": "https://api.tally.so/mcp",
    "status": "connected",
    "createdAt": "2024-01-15T10:30:00.000Z",
    "updatedAt": "2024-01-15T10:30:45.000Z"
  }
]
```

### Auth Data (`data/auth/{connectionId}.json`)
```json
{
  "iv": "...",
  "encryptedData": "...",
  "authTag": "..."
}
```

**Decrypted content:**
```json
{
  "clientId": "generated-uuid",
  "clientSecret": "generated-secret",
  "token": {
    "accessToken": "...",
    "refreshToken": "...",
    "expiresAt": 1705318800000,
    "tokenType": "Bearer",
    "scope": "mcp"
  }
}
```

### Capabilities Cache (`data/capabilities/{connectionId}.json`)
```json
{
  "connectionId": "conn_abc123456789",
  "tools": [
    {
      "name": "get_forms",
      "description": "Get all Tally forms",
      "inputSchema": {
        "type": "object",
        "properties": {}
      }
    }
  ],
  "cachedAt": "2024-01-15T10:30:45.000Z"
}
```

## Error Handling

### Connection Errors

| Error | Status | Action |
|-------|--------|--------|
| Network error | `error` | Show error message, allow retry |
| Invalid URL | `error` | Show validation error |
| Auth required | `pending` | Start OAuth flow |
| Auth failed | `auth_required` | Show "Reconnect" button |
| Token expired | `auth_required` | Auto-refresh or show "Reconnect" |
| Server unavailable | `error` | Show error, allow retry |

### OAuth Errors

| Error | Message | Action |
|-------|---------|--------|
| `access_denied` | User denied authorization | Return to connections page with error |
| `invalid_request` | Missing parameters | Show error, restart flow |
| `invalid_state` | State mismatch or expired | Clear session, restart flow |
| `server_error` | OAuth server error | Show error, allow retry |

## Token Refresh Flow

When a token is about to expire (within 5 minutes):

1. **Check Token Expiry**
   ```typescript
   if (token.expiresAt < Date.now() + 5 * 60 * 1000) {
     // Token expiring soon
   }
   ```

2. **Refresh Token**
   ```typescript
   const newToken = await refreshOAuthToken(connectionId);
   ```

3. **Update Client**
   ```typescript
   client.updateToken(newToken);
   ```

4. **Retry Operation**
   ```typescript
   const result = await client.callTool(toolName, args);
   ```

## Multi-Connection Support

The gateway supports multiple connections to the same or different MCP servers:

```
Connections:
  ├─ Tally Account 1 (conn_abc123)
  │  └─ https://api.tally.so/mcp
  ├─ Tally Account 2 (conn_def456)
  │  └─ https://api.tally.so/mcp
  └─ Another MCP Server (conn_ghi789)
     └─ https://other-server.com/mcp
```

Each connection has:
- ✅ Unique connection ID
- ✅ Isolated OAuth credentials
- ✅ Separate token storage
- ✅ Independent tool discovery
- ✅ Separate connection status

## Security Considerations

1. **Credential Isolation**
   - Each connection has unique credentials
   - Credentials never shared between connections
   - Credentials stored encrypted at rest

2. **Token Storage**
   - Tokens encrypted with `ENCRYPTION_SECRET`
   - AES-256-GCM encryption
   - Auth tag verification on read

3. **CSRF Protection**
   - OAuth state parameter validated
   - State expires after 30 minutes
   - One-time use only

4. **PKCE**
   - Code challenge sent in authorization
   - Code verifier used in token exchange
   - Prevents authorization code interception

5. **Redirect URI Validation**
   - Server validates redirect URI matches registered
   - Prevents redirect attacks

## Testing the Flow

### Manual Testing Steps

1. **Start the gateway**: `npm run dev`
2. **Open browser**: Navigate to `http://localhost:3000`
3. **Add connection**: Click "Add Connection"
4. **Enter URL**: `https://api.tally.so/mcp`
5. **Authorize**: Complete OAuth flow
6. **Verify connection**: Check connections list
7. **Test tool call**: Call a tool from debug page

### Automated Testing

```typescript
// Test connection flow
describe('Connection Flow', () => {
  it('should detect auth requirement', async () => {
    const response = await fetch('/api/connections', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Test',
        provider: 'tally',
        mcpEndpoint: 'https://api.tally.so/mcp'
      })
    });
    
    const result = await response.json();
    expect(result.requiresAuth).toBe(true);
    expect(result.authorizationUrl).toContain('oauth/authorize');
  });
});
```

## Comparison with Claude Desktop

| Feature | Claude Desktop | Tally MCP Gateway |
|---------|---------------|-------------------|
| Connection method | Config file | Web UI + OAuth |
| Authentication | Static credentials | Dynamic per-connection |
| Multi-account | Manual config edits | Built-in UI |
| Token refresh | Manual | Automatic |
| Connection status | Not visible | Real-time UI |
| Tool discovery | On demand | Cached |
| Error handling | Retry manually | Auto-retry + UI feedback |

## Future Enhancements

1. **Auto-discovery**: Detect MCP servers from well-known endpoints
2. **Connection templates**: Pre-configured settings for popular servers
3. **Connection import/export**: Share connection configs (without credentials)
4. **Connection groups**: Organize connections by workspace or project
5. **Health monitoring**: Periodic health checks and alerts
6. **Connection sharing**: Share connections within a team (enterprise feature)
