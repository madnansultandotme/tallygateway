# OAuth Flow Logging Documentation

This document describes the comprehensive logging added to the OAuth authorization flow in the Tally MCP Gateway.

## Overview

All OAuth-related operations are now logged to `data/logs/requests.jsonl` for debugging, monitoring, and audit purposes. Each log entry includes timing information, success status, and detailed request/response data.

## Log Entry Structure

Each log entry follows this structure (defined in `lib/mcp/types.ts`):

```typescript
interface LogEntry {
  timestamp: string;           // ISO 8601 timestamp
  connectionId: string;        // Connection ID or 'pending'/'failed'
  toolName: string;            // Operation name
  duration: number;            // Execution time in milliseconds
  success: boolean;            // Operation success status
  errorCode?: string;          // Optional error code
  errorMessage?: string;       // Optional error message
  error?: string;              // Detailed error description
  request?: Record<string, unknown>;   // Request details
  response?: Record<string, unknown>;  // Response details
}
```

## OAuth Start (`/api/tally/oauth/start`)

### Logged Operations

#### 1. OAuth Start Success
```json
{
  "timestamp": "2024-01-15T10:30:00.000Z",
  "connectionId": "pending",
  "toolName": "oauth_start",
  "duration": 45,
  "success": true,
  "request": {
    "clientId": "uuid-generated-client-id",
    "state": "random-state-string",
    "redirectUri": "http://localhost:3000/api/tally/oauth/callback",
    "scope": "mcp",
    "codeChallengeMethod": "S256"
  }
}
```

#### 2. OAuth Start Failure
```json
{
  "timestamp": "2024-01-15T10:30:00.000Z",
  "connectionId": "failed",
  "toolName": "oauth_start",
  "duration": 23,
  "success": false,
  "error": "Failed to save OAuth session"
}
```

## OAuth Callback (`/api/tally/oauth/callback`)

### Logged Operations

#### 1. Initial Callback Receipt
Logged immediately when the callback is received:
```json
{
  "timestamp": "2024-01-15T10:31:00.000Z",
  "connectionId": "pending",
  "toolName": "oauth_callback",
  "duration": 0,
  "success": false,
  "request": {
    "hasCode": true,
    "hasState": true,
    "error": null,
    "errorDescription": null
  }
}
```

#### 2. Authorization Error
When Tally returns an OAuth error:
```json
{
  "timestamp": "2024-01-15T10:31:00.000Z",
  "connectionId": "failed",
  "toolName": "oauth_callback",
  "duration": 12,
  "success": false,
  "error": "OAuth error: access_denied - User denied authorization"
}
```

#### 3. Missing Parameters
When required parameters are missing:
```json
{
  "timestamp": "2024-01-15T10:31:00.000Z",
  "connectionId": "failed",
  "toolName": "oauth_callback",
  "duration": 8,
  "success": false,
  "error": "Missing code or state parameter"
}
```

#### 4. Invalid Session
When the OAuth session is invalid or expired:
```json
{
  "timestamp": "2024-01-15T10:31:00.000Z",
  "connectionId": "failed",
  "toolName": "oauth_callback",
  "duration": 15,
  "success": false,
  "error": "Invalid or expired OAuth state"
}
```

#### 5. Token Exchange Success
When the authorization code is successfully exchanged for tokens:
```json
{
  "timestamp": "2024-01-15T10:31:00.000Z",
  "connectionId": "pending",
  "toolName": "oauth_token_exchange",
  "duration": 234,
  "success": true,
  "response": {
    "hasAccessToken": true,
    "hasRefreshToken": true,
    "expiresIn": 3600,
    "tokenType": "Bearer",
    "scope": "mcp"
  }
}
```

#### 6. Token Exchange Failure
When token exchange fails:
```json
{
  "timestamp": "2024-01-15T10:31:00.000Z",
  "connectionId": "failed",
  "toolName": "oauth_token_exchange",
  "duration": 156,
  "success": false,
  "error": "Token exchange failed: Unauthorized",
  "response": {
    "status": 401,
    "body": "Invalid authorization code"
  }
}
```

#### 7. MCP Connection Success
When successfully connecting to Tally's MCP server:
```json
{
  "timestamp": "2024-01-15T10:31:00.000Z",
  "connectionId": "conn_abc123456789",
  "toolName": "mcp_connect",
  "duration": 567,
  "success": true,
  "response": {
    "toolCount": 12,
    "tools": ["get_forms", "get_responses", "create_form", ...]
  }
}
```

#### 8. MCP Connection Failure
When MCP connection fails:
```json
{
  "timestamp": "2024-01-15T10:31:00.000Z",
  "connectionId": "conn_abc123456789",
  "toolName": "mcp_connect",
  "duration": 0,
  "success": false,
  "error": "Connection timeout to MCP server"
}
```

#### 9. Connection Creation Success
Final log when connection is successfully created:
```json
{
  "timestamp": "2024-01-15T10:31:00.000Z",
  "connectionId": "conn_abc123456789",
  "toolName": "oauth_callback",
  "duration": 1234,
  "success": true,
  "response": {
    "connectionId": "conn_abc123456789",
    "workspaceName": "Tally Account",
    "toolCount": 12,
    "credentialsStored": true
  }
}
```

#### 10. Overall Callback Failure
When any error occurs during the callback:
```json
{
  "timestamp": "2024-01-15T10:31:00.000Z",
  "connectionId": "failed",
  "toolName": "oauth_callback",
  "duration": 456,
  "success": false,
  "error": "Failed to save connection: Database error"
}
```

## Token Refresh (`lib/tally/token-refresh.ts`)

### Logged Operations

#### 1. Missing Auth Data
```json
{
  "timestamp": "2024-01-15T10:45:00.000Z",
  "connectionId": "conn_abc123456789",
  "toolName": "token_refresh",
  "duration": 23,
  "success": false,
  "error": "No auth data found for connection conn_abc123456789"
}
```

#### 2. Missing Refresh Token
```json
{
  "timestamp": "2024-01-15T10:45:00.000Z",
  "connectionId": "conn_abc123456789",
  "toolName": "token_refresh",
  "duration": 18,
  "success": false,
  "error": "No refresh token available"
}
```

#### 3. Token Refresh Failure
```json
{
  "timestamp": "2024-01-15T10:45:00.000Z",
  "connectionId": "conn_abc123456789",
  "toolName": "token_refresh",
  "duration": 234,
  "success": false,
  "error": "Token refresh failed: Unauthorized - Refresh token expired",
  "response": {
    "status": 401,
    "body": "Refresh token expired"
  }
}
```

#### 4. Token Refresh Success
```json
{
  "timestamp": "2024-01-15T10:45:00.000Z",
  "connectionId": "conn_abc123456789",
  "toolName": "token_refresh",
  "duration": 189,
  "success": true,
  "response": {
    "hasAccessToken": true,
    "hasRefreshToken": true,
    "expiresAt": 1705318800000,
    "tokenType": "Bearer"
  }
}
```

## Viewing Logs

### Using the API

Logs can be read programmatically using the `readLogs` function from `lib/storage/json-storage.ts`:

```typescript
import { readLogs } from '@/lib/storage/json-storage';

// Read last 100 log entries
const logs = await readLogs(100);

// Filter OAuth-related logs
const oauthLogs = logs.filter(log => 
  log.toolName.startsWith('oauth_') || 
  log.toolName === 'token_refresh'
);
```

### Using Command Line

View recent logs:
```bash
# Last 20 lines
tail -n 20 data/logs/requests.jsonl

# Follow logs in real-time
tail -f data/logs/requests.jsonl

# Filter OAuth logs
grep "oauth" data/logs/requests.jsonl

# Pretty print with jq
cat data/logs/requests.jsonl | jq .
```

### Log File Location

- **Path**: `data/logs/requests.jsonl`
- **Format**: JSON Lines (one JSON object per line)
- **Rotation**: Automatically rotated when file exceeds 10MB
- **Archived logs**: `data/logs/requests-{timestamp}.jsonl`

## Privacy and Security Considerations

### What is Logged
✅ Connection IDs (safe to log)
✅ Operation names and durations
✅ Success/failure status
✅ Error messages
✅ Client IDs (UUIDs, safe to log)
✅ Token metadata (types, expiry times)
✅ Redirect URIs
✅ Tool counts and names

### What is NOT Logged
❌ Client secrets (never logged)
❌ Access tokens (never logged)
❌ Refresh tokens (never logged)
❌ Authorization codes (never logged)
❌ PKCE code verifiers (never logged)
❌ User personal information

### Security Best Practices

1. **Log Rotation**: Logs are automatically rotated at 10MB to prevent disk space issues
2. **File Permissions**: Ensure `data/logs/` directory is not publicly accessible via web
3. **Sensitive Data**: Never log credentials or tokens
4. **Production**: Consider forwarding logs to a secure logging service (e.g., CloudWatch, Datadog)

## Monitoring and Alerts

### Key Metrics to Monitor

1. **OAuth Success Rate**
   ```typescript
   const successRate = oauthLogs.filter(l => l.success).length / oauthLogs.length;
   ```

2. **Average OAuth Duration**
   ```typescript
   const avgDuration = oauthLogs.reduce((sum, l) => sum + l.duration, 0) / oauthLogs.length;
   ```

3. **Token Refresh Failures**
   ```typescript
   const refreshFailures = logs.filter(l => 
     l.toolName === 'token_refresh' && !l.success
   );
   ```

4. **Common Errors**
   ```typescript
   const errorCounts = logs
     .filter(l => !l.success)
     .reduce((acc, l) => {
       const error = l.error || 'Unknown';
       acc[error] = (acc[error] || 0) + 1;
       return acc;
     }, {});
   ```

### Recommended Alerts

- Alert when OAuth success rate drops below 95%
- Alert when token refresh failures exceed 5% of attempts
- Alert when average OAuth duration exceeds 5 seconds
- Alert on specific error patterns (e.g., repeated "invalid_state" errors)

## Troubleshooting with Logs

### Example: Debug Failed OAuth Flow

1. **Find the relevant logs**:
   ```bash
   grep "oauth_callback" data/logs/requests.jsonl | tail -n 10
   ```

2. **Check for specific errors**:
   ```bash
   grep "oauth_callback" data/logs/requests.jsonl | grep '"success":false'
   ```

3. **Analyze token exchange issues**:
   ```bash
   grep "oauth_token_exchange" data/logs/requests.jsonl | jq 'select(.success == false)'
   ```

### Common Issues and Log Patterns

| Issue | Log Pattern | Solution |
|-------|-------------|----------|
| User denies authorization | `"error": "OAuth error: access_denied"` | User must approve authorization |
| Expired session | `"error": "Invalid or expired OAuth state"` | Session expired (>30 min), restart flow |
| Token exchange fails | `"toolName": "oauth_token_exchange", "success": false` | Check client credentials or authorization code |
| MCP connection fails | `"toolName": "mcp_connect", "success": false` | Check MCP endpoint URL or token validity |
| Token refresh fails | `"toolName": "token_refresh", "success": false` | Refresh token expired, re-authenticate |

## Implementation Details

### Files Modified

1. **`lib/mcp/types.ts`**
   - Extended `LogEntry` interface with `request`, `response`, and `error` fields

2. **`app/api/tally/oauth/start/route.ts`**
   - Added logging for OAuth initialization
   - Logs success with request details
   - Logs failures with error messages

3. **`app/api/tally/oauth/callback/route.ts`**
   - Added comprehensive logging throughout the callback flow
   - Logs each step: callback receipt, token exchange, MCP connection, connection creation
   - Logs all errors with context

4. **`lib/tally/token-refresh.ts`**
   - Added logging for token refresh operations
   - Logs success with new token metadata
   - Logs failures with detailed error information

### Log Storage

All logs are appended to `data/logs/requests.jsonl` using the `appendLog()` function from `lib/storage/json-storage.ts`. This function:
- Never throws errors (logging failures don't break the app)
- Creates the log directory if it doesn't exist
- Appends in JSON Lines format (one JSON object per line)
- Supports automatic log rotation

## Future Enhancements

Potential improvements to the logging system:

1. **Structured Error Codes**: Add specific error codes for different failure scenarios
2. **Performance Metrics**: Add more granular timing for each step
3. **User Context**: Add anonymized user identifiers for better debugging
4. **Log Levels**: Support different log levels (DEBUG, INFO, WARN, ERROR)
5. **External Logging**: Integration with external logging services
6. **Log Analysis Dashboard**: Build a UI to visualize and analyze logs
7. **Real-time Monitoring**: WebSocket-based real-time log streaming
8. **Retention Policies**: Configurable log retention and cleanup policies
