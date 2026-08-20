# Multi-Tenant Architecture

## Overview

Your MCP Gateway supports **multiple Tally accounts** simultaneously, allowing you to manage forms across different workspaces, clients, or organizations through a single unified interface.

## How Multiple Accounts Work

### 1. Connection Management

Each Tally account is represented as a separate **connection**:

```
Connection 1: Personal Tally Account (conn_abc123)
├── OAuth Credentials (unique client_id + client_secret)
├── Access Token + Refresh Token
├── MCP Endpoint: https://api.tally.so/mcp
└── 26 Tools (list_forms, create_new_form, etc.)

Connection 2: Work Tally Account (conn_def456)
├── OAuth Credentials (unique client_id + client_secret)
├── Access Token + Refresh Token
├── MCP Endpoint: https://api.tally.so/mcp
└── 26 Tools (list_forms, create_new_form, etc.)

Connection 3: Client A's Tally Account (conn_ghi789)
├── OAuth Credentials (unique client_id + client_secret)
├── Access Token + Refresh Token
├── MCP Endpoint: https://api.tally.so/mcp
└── 26 Tools (list_forms, create_new_form, etc.)
```

### 2. Tool Aggregation

The gateway **aggregates** all tools from all connections:

**Before Aggregation** (Internal):
```
Connection 1: 26 tools
Connection 2: 26 tools
Connection 3: 26 tools
Total: 78 tool instances
```

**After Aggregation** (Exposed to clients):
```
Gateway exposes: 26 unique tools
(deduplicated by name)
```

MCP clients see **one set of 26 tools**, not 78 duplicates.

### 3. Automatic Routing

When a tool is called, the gateway **automatically routes** it to the correct connection:

```typescript
// Client calls: list_forms
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "list_forms",
    "arguments": {}
  }
}

// Gateway logic:
1. Find all connections that have "list_forms" tool
2. Select routing strategy (currently: first available)
3. Route to selected connection (e.g., conn_abc123)
4. Execute tool on that connection's Tally account
5. Return result to client
```

## Current Routing Strategy

### Strategy: First Available Connection

**Current Implementation**:
```typescript
// In app/mcp/route.ts
const matchingTools = toolRegistry.findToolsByName(name);
const tool = matchingTools[0];  // Use first match
const connectionId = tool.connectionId;
```

**What This Means**:
- When multiple connections have the same tool, the **first connected account** is used
- Connection order is based on **creation time** (oldest first)
- Simple and predictable behavior

**Example**:
```
You have 3 Tally accounts connected:
1. Personal (conn_abc, created 2026-01-01)
2. Work (conn_def, created 2026-01-02)
3. Client A (conn_ghi, created 2026-01-03)

When you call "list_forms":
→ Routes to Personal account (conn_abc)
→ Returns forms from Personal Tally workspace
```

## Future Routing Strategies

Your architecture supports these routing strategies (not yet implemented):

### 1. Connection Selection by Argument

**Concept**: Specify which connection to use in tool arguments

```typescript
// Call tool on specific connection
{
  "name": "list_forms",
  "arguments": {
    "_connectionId": "conn_def456",  // Route to Work account
    "workspaceId": "workspace123"
  }
}
```

**Implementation**:
```typescript
async function handleToolsCall(params: any) {
  const { name, arguments: args } = params;
  
  // Check for explicit connection preference
  const preferredConnectionId = args?._connectionId;
  
  if (preferredConnectionId) {
    const tool = toolRegistry.findTool(name, preferredConnectionId);
    if (tool) {
      // Route to preferred connection
      const client = connectionManager.getClient(preferredConnectionId);
      return await client.callTool(name, args);
    }
  }
  
  // Fall back to default routing
  // ...
}
```

### 2. Round-Robin Load Balancing

**Concept**: Distribute tool calls evenly across all connections

```typescript
class RoundRobinRouter {
  private currentIndex = 0;
  
  selectConnection(availableConnections: string[]): string {
    const connection = availableConnections[this.currentIndex];
    this.currentIndex = (this.currentIndex + 1) % availableConnections.length;
    return connection;
  }
}

// Usage:
const connections = matchingTools.map(t => t.connectionId);
const selectedConnection = router.selectConnection(connections);
```

**Benefits**:
- Distributes API rate limits across multiple accounts
- Better performance with concurrent requests

### 3. Workspace-Based Routing

**Concept**: Route based on workspace ID in the tool arguments

```typescript
// Map workspaces to connections
const workspaceMap = {
  'workspace_personal': 'conn_abc123',
  'workspace_work': 'conn_def456',
  'workspace_client_a': 'conn_ghi789',
};

// In tool call:
const workspaceId = args.workspaceId;
const connectionId = workspaceMap[workspaceId] || matchingTools[0].connectionId;
```

**Benefits**:
- Semantic routing (forms in work workspace → work account)
- Prevents cross-account confusion

### 4. Least-Recently-Used (LRU)

**Concept**: Route to the connection used least recently

```typescript
class LRURouter {
  private lastUsed = new Map<string, number>();
  
  selectConnection(availableConnections: string[]): string {
    return availableConnections.reduce((lru, conn) => {
      const lastUsedTime = this.lastUsed.get(conn) || 0;
      const lruTime = this.lastUsed.get(lru) || 0;
      return lastUsedTime < lruTime ? conn : lru;
    });
  }
  
  recordUse(connectionId: string): void {
    this.lastUsed.set(connectionId, Date.now());
  }
}
```

**Benefits**:
- Balances token refresh timing
- Reduces risk of rate limiting

### 5. Priority-Based Routing

**Concept**: Assign priority to connections

```typescript
// In connection metadata
{
  "id": "conn_abc123",
  "provider": "tally",
  "name": "Personal Account",
  "priority": 1  // Higher = preferred
}

{
  "id": "conn_def456",
  "provider": "tally",
  "name": "Work Account",
  "priority": 10  // Preferred for general use
}

// Route to highest priority connection
const tool = matchingTools.sort((a, b) => b.priority - a.priority)[0];
```

## Practical Use Cases

### Use Case 1: Separate Personal and Work Forms

**Setup**:
```
Connection 1: Personal Tally (personal@email.com)
Connection 2: Work Tally (work@company.com)
```

**Current Behavior**:
- All tool calls route to Personal account (created first)
- To create forms in Work account, temporarily disconnect Personal

**With Connection Selection** (future):
```typescript
// Create form in personal account
await callTool('create_new_form', {
  _connectionId: 'conn_personal',
  title: 'Personal Survey'
});

// Create form in work account
await callTool('create_new_form', {
  _connectionId: 'conn_work',
  title: 'Employee Feedback'
});
```

### Use Case 2: Agency Managing Multiple Clients

**Setup**:
```
Connection 1: Client A's Tally
Connection 2: Client B's Tally
Connection 3: Client C's Tally
```

**Current Behavior**:
- All tool calls route to Client A (first connection)

**With Workspace Mapping** (future):
```typescript
// Automatically route based on workspace
const workspaceToConnection = {
  'ws_client_a': 'conn_client_a',
  'ws_client_b': 'conn_client_b',
  'ws_client_c': 'conn_client_c',
};

// Calling list_forms with workspaceId automatically routes to correct client
```

### Use Case 3: High-Volume Form Creation

**Setup**:
```
Connection 1: Tally Account 1
Connection 2: Tally Account 2
Connection 3: Tally Account 3
```

**With Round-Robin** (future):
- Request 1 → Account 1
- Request 2 → Account 2
- Request 3 → Account 3
- Request 4 → Account 1 (cycle continues)
- **Benefit**: Distribute rate limits, faster parallel processing

## How to Add Multiple Accounts (Today)

### Step 1: Connect First Account

1. Visit http://localhost:3000
2. Click "Add Connection"
3. Enter MCP URL: `https://api.tally.so/mcp`
4. Click "Connect" and authorize Tally Account #1
5. Connection created: `conn_abc123`

### Step 2: Connect Second Account

1. Click "Add Connection" again
2. Enter same URL: `https://api.tally.so/mcp`
3. Click "Connect" and authorize Tally Account #2
4. Connection created: `conn_def456`

### Step 3: Connect Third Account

1. Click "Add Connection" again
2. Enter same URL: `https://api.tally.so/mcp`
3. Click "Connect" and authorize Tally Account #3
4. Connection created: `conn_ghi789`

### Step 4: Verify All Connections

Visit http://localhost:3000/mcp to see:
```json
{
  "server": "Tally MCP Gateway",
  "connections": 3,
  "stats": {
    "totalConnections": 3,
    "totalTools": 78,      // 26 tools × 3 connections
    "uniqueToolNames": 26  // Deduplicated
  }
}
```

## Connection Isolation

Each connection is **completely isolated**:

### Separate OAuth Credentials
```
conn_abc123/
├── Unique client_id: uuid_1
├── Unique client_secret: secret_1
└── Encrypted storage: data/auth/conn_abc123.json

conn_def456/
├── Unique client_id: uuid_2
├── Unique client_secret: secret_2
└── Encrypted storage: data/auth/conn_def456.json
```

### Separate Token Management
- Each connection maintains its own access_token
- Token refresh is independent per connection
- One expired token doesn't affect other connections

### Separate Tool Caching
```
data/capabilities/conn_abc123.json  (26 tools from Account 1)
data/capabilities/conn_def456.json  (26 tools from Account 2)
data/capabilities/conn_ghi789.json  (26 tools from Account 3)
```

### Separate Request Logging
```jsonl
// data/logs/requests.jsonl
{"connectionId":"conn_abc123","toolName":"list_forms",...}
{"connectionId":"conn_def456","toolName":"create_new_form",...}
{"connectionId":"conn_abc123","toolName":"save_form",...}
```

## Implementing Custom Routing

If you want to implement connection selection now, here's how:

### Option 1: Modify the Gateway Endpoint

```typescript
// In app/mcp/route.ts - handleToolsCall function

async function handleToolsCall(params: any) {
  const { name, arguments: args } = params;

  // Extract connection preference from arguments
  const preferredConnectionId = args?._connectionId;
  delete args?._connectionId; // Remove from actual tool args

  let connectionId: string;

  if (preferredConnectionId) {
    // Use specified connection
    const tool = toolRegistry.findTool(name, preferredConnectionId);
    if (!tool) {
      throw new Error(`Tool '${name}' not found in connection ${preferredConnectionId}`);
    }
    connectionId = preferredConnectionId;
  } else {
    // Use default routing (first available)
    const matchingTools = toolRegistry.findToolsByName(name);
    if (matchingTools.length === 0) {
      throw new Error(`Tool '${name}' not found in any connection`);
    }
    connectionId = matchingTools[0].connectionId;
  }

  console.log(`[MCP Gateway] Routing to connection: ${connectionId}`);

  const client = connectionManager.getClient(connectionId);
  const result = await client.callTool(name, args);

  return result;
}
```

### Option 2: Create a Connection Selector Tool

Add a special tool that lets clients query and select connections:

```typescript
// Add to handleToolsList():
tools.push({
  name: '_select_connection',
  description: 'Select which Tally connection to use for subsequent calls',
  inputSchema: {
    type: 'object',
    properties: {
      connectionId: {
        type: 'string',
        description: 'ID of the connection to use',
      },
    },
    required: ['connectionId'],
  },
});

tools.push({
  name: '_list_connections',
  description: 'List all available Tally connections',
  inputSchema: {
    type: 'object',
    properties: {},
  },
});
```

## Monitoring Multiple Connections

### Check Connection Status

```bash
curl http://localhost:3000/api/connections
```

Returns:
```json
{
  "success": true,
  "connections": [
    {
      "id": "conn_abc123",
      "name": "Personal Account",
      "status": "connected",
      "workspace": "Personal Workspace"
    },
    {
      "id": "conn_def456",
      "name": "Work Account",
      "status": "connected",
      "workspace": "Company Workspace"
    }
  ]
}
```

### View Tools Per Connection

```bash
curl http://localhost:3000/api/debug/tools
```

Shows which connection owns which tools.

### Check Logs

```bash
# View recent tool calls grouped by connection
tail -f data/logs/requests.jsonl | jq 'select(.connectionId)'
```

## Summary

### Current State ✅
- Multiple Tally accounts supported
- Each connection has unique OAuth credentials
- Tools aggregated and deduplicated
- Automatic routing to first available connection
- Complete connection isolation

### Planned Enhancements 🚧
- Connection selection via `_connectionId` argument
- Round-robin load balancing
- Workspace-based routing
- Priority-based routing
- Connection health monitoring
- Automatic failover to backup connections

### Your Next Steps
1. Connect multiple Tally accounts at http://localhost:3000
2. Test tool calls through http://localhost:3000/mcp
3. Monitor which connection handles each call in the logs
4. (Optional) Implement custom routing strategy for your use case
