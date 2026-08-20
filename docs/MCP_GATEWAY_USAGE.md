# MCP Gateway Usage Guide

Your Tally MCP Gateway is now running and can be used by any MCP client!

## Gateway Endpoint

```
http://localhost:3000/mcp
```

This endpoint aggregates all tools from all your connected Tally accounts into a single MCP server interface.

## Quick Start

### 1. Check Gateway Status

Visit in your browser:
```
http://localhost:3000/mcp
```

You should see:
```json
{
  "server": "Tally MCP Gateway",
  "version": "1.0.0",
  "endpoint": "/api/mcp",
  "protocol": "MCP JSON-RPC 2.0",
  "status": "running",
  "connections": 1,
  "stats": {
    "totalConnections": 1,
    "totalTools": 26,
    "uniqueToolNames": 26
  }
}
```

### 2. Connect from Kiro

Update your `.kiro/settings/mcp.json` to:

```json
{
  "mcpServers": {
    "tally-gateway": {
      "url": "http://localhost:3000/mcp",
      "disabled": false
    }
  }
}
```

Then restart Kiro or reload the MCP connection.

### 3. Connect from Claude Desktop

Add to your Claude Desktop MCP config (`~/Library/Application Support/Claude/claude_desktop_config.json` on Mac, `%APPDATA%\Claude\claude_desktop_config.json` on Windows):

```json
{
  "mcpServers": {
    "tally-gateway": {
      "command": "npx",
      "args": ["-y", "mcp-client-stdio", "http://localhost:3000/mcp"]
    }
  }
}
```

## Testing with cURL

### Initialize Connection

```bash
curl -X POST http://localhost:3000/mcp \
  -H "Content-Type: application/json" \
  -d '{
    "jsonrpc": "2.0",
    "id": 1,
    "method": "initialize",
    "params": {
      "protocolVersion": "2024-11-05",
      "capabilities": {},
      "clientInfo": {
        "name": "test-client",
        "version": "1.0.0"
      }
    }
  }'
```

### List Available Tools

```bash
curl -X POST http://localhost:3000/mcp \
  -H "Content-Type: application/json" \
  -d '{
    "jsonrpc": "2.0",
    "id": 2,
    "method": "tools/list",
    "params": {}
  }'
```

### Call a Tool (List Workspaces)

```bash
curl -X POST http://localhost:3000/mcp \
  -H "Content-Type: application/json" \
  -d '{
    "jsonrpc": "2.0",
    "id": 3,
    "method": "tools/call",
    "params": {
      "name": "list_workspaces",
      "arguments": {}
    }
  }'
```

### Call a Tool (List Forms)

```bash
curl -X POST http://localhost:3000/mcp \
  -H "Content-Type: application/json" \
  -d '{
    "jsonrpc": "2.0",
    "id": 4,
    "method": "tools/call",
    "params": {
      "name": "list_forms",
      "arguments": {
        "workspaceId": "your-workspace-id"
      }
    }
  }'
```

### Call a Tool (Create New Form)

```bash
curl -X POST http://localhost:3000/mcp \
  -H "Content-Type: application/json" \
  -d '{
    "jsonrpc": "2.0",
    "id": 5,
    "method": "tools/call",
    "params": {
      "name": "create_new_form",
      "arguments": {
        "workspaceId": "your-workspace-id",
        "title": "My Test Form"
      }
    }
  }'
```

## Available Tools (26 Total)

Your gateway exposes all Tally MCP tools:

### Form Building
- `set_form_title` - Set or update the form title
- `create_blocks` - Create new blocks (questions, text, images)
- `configure_blocks` - Configure block properties
- `update_text` - Update text/HTML content for blocks
- `list_blocks` - List all blocks in the form
- `move_blocks` - Move blocks to different positions
- `remove_blocks` - Remove blocks from the form
- `remove_questions` - Remove entire questions
- `remove_pages` - Remove page breaks
- `reposition_questions` - Reposition questions
- `reposition_pages` - Reposition page breaks
- `set_column_layout` - Set multi-column layout

### Form Logic
- `apply_logic` - Apply conditional logic rules

### Form Settings
- `update_settings` - Update form settings
- `update_styling` - Update form styling
- `update_custom_css` - Update custom CSS
- `inspect_custom_css` - Inspect current custom CSS

### Workspace & Forms
- `list_workspaces` - List available workspaces
- `list_forms` - List forms in a workspace
- `load_form` - Load an existing form for editing
- `create_new_form` - Create a new form
- `save_form` - Save changes to a form

### Data & Analytics
- `fetch_submissions` - Fetch form submissions
- `fetch_insights` - Fetch form analytics

### Utilities
- `search_documentation` - Search Tally documentation
- `extract_brand` - Extract brand colors from a website

## Multi-Connection Routing

When you connect multiple Tally accounts:

1. **Tool Aggregation**: All tools from all connections are combined
2. **Deduplication**: Tools with the same name are deduplicated
3. **Automatic Routing**: Tool calls are automatically routed to the first available connection that has that tool
4. **Transparent**: Clients don't need to know about individual connections

### Example: Multiple Tally Accounts

```
Connection 1 (Personal): 26 tools
Connection 2 (Work):     26 tools
Connection 3 (Client A): 26 tools

Gateway exposes: 26 unique tools
Tool calls route to appropriate connection automatically
```

## Architecture

```
┌─────────────────┐
│   MCP Client    │ (Kiro, Claude Desktop, etc.)
│  (Your Tool)    │
└────────┬────────┘
         │ JSON-RPC 2.0
         ▼
┌─────────────────────────────────────────────┐
│      Tally MCP Gateway (localhost:3000)     │
│  ┌───────────────────────────────────────┐  │
│  │     MCP Server (/mcp)                 │  │
│  │  - initialize                         │  │
│  │  - tools/list (aggregates all tools)  │  │
│  │  - tools/call (routes to connection)  │  │
│  └────────────┬──────────────────────────┘  │
│               │                              │
│  ┌────────────▼──────────────────────────┐  │
│  │    Connection Manager                 │  │
│  │  - conn_xxx (Tally Account 1)        │  │
│  │  - conn_yyy (Tally Account 2)        │  │
│  │  - conn_zzz (Tally Account 3)        │  │
│  └────────────┬──────────────────────────┘  │
└───────────────┼──────────────────────────────┘
                │ OAuth + MCP
                ▼
┌─────────────────────────────────────────────┐
│         Tally MCP Servers                   │
│  - api.tally.so/mcp (Account 1)            │
│  - api.tally.so/mcp (Account 2)            │
│  - api.tally.so/mcp (Account 3)            │
└─────────────────────────────────────────────┘
```

## Next Steps

1. **Connect More Accounts**: Add more Tally accounts at http://localhost:3000
2. **Test Tools**: Use the examples above to test tool execution
3. **Build Applications**: Use the gateway in your own MCP clients
4. **Monitor Logs**: Check `data/logs/requests.jsonl` for all requests

## Troubleshooting

### Gateway Not Starting
- Make sure Next.js server is running: `npm run dev`
- Check port 3000 is not in use

### No Tools Listed
- Make sure you have at least one connected Tally account
- Visit http://localhost:3000 to connect an account
- Check connection status at http://localhost:3000/api/connections

### Tool Calls Failing
- Verify connection is still active (tokens haven't expired)
- Check logs at `data/logs/requests.jsonl`
- Try refreshing tools at http://localhost:3000/debug/tools

### MCP Client Can't Connect
- Make sure the gateway URL is correct: `http://localhost:3000/mcp`
- Check that your Next.js server is running
- Try the GET endpoint first to verify it's responding

## Advanced: Direct Tool Execution API

You can also call tools directly via REST API:

```bash
curl -X POST http://localhost:3000/api/tools/execute \
  -H "Content-Type: application/json" \
  -d '{
    "connectionId": "conn_c9c4c24cf41a",
    "toolName": "list_workspaces",
    "arguments": {}
  }'
```

This bypasses the MCP layer and calls tools directly.
