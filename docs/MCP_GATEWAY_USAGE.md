# MCP Gateway Usage Guide

Complete guide for using the Tally MCP Gateway with multiple accounts.

## 🌐 Overview

The Tally MCP Gateway is a multi-tenant proxy that aggregates tools from multiple Tally accounts into a single MCP endpoint at:

```
http://localhost:3000/mcp
```

### Features
- ✅ Connect multiple Tally accounts simultaneously
- ✅ Route tool calls to specific accounts per-call or set a default
- ✅ Manage forms across different workspaces from one interface
- ✅ OAuth authentication per connection
- ✅ Encrypted credential storage
- ✅ 28 total tools (26 Tally + 2 Gateway management)

---

## 🔧 Gateway Management Tools

### 1. **List Connections** (`gateway_list_connections`)

View all connected Tally accounts and their status.

**Usage:**
```json
{
  "name": "gateway_list_connections",
  "arguments": {}
}
```

**Returns:**
```json
{
  "connections": [
    {
      "id": "conn_c9c4c24cf41a",
      "name": "dev adnan",
      "workspace": "Tally Account",
      "status": "connected",
      "createdAt": "2026-08-20T18:16:53.144Z",
      "updatedAt": "2026-08-20T19:11:42.194Z"
    }
  ],
  "total": 2,
  "instructions": { ... }
}
```

---

### 2. **Switch Default Connection** (`gateway_switch_connection`)

Set which account to use by default for all subsequent tool calls.

**Usage - By Name (Recommended):**
```json
{
  "name": "gateway_switch_connection",
  "arguments": {
    "connectionName": "tech-mom"
  }
}
```

**Usage - By ID:**
```json
{
  "name": "gateway_switch_connection",
  "arguments": {
    "connectionId": "conn_c9c4c24cf41a"
  }
}
```

**Returns:**
```json
{
  "success": true,
  "message": "Successfully switched to connection \"tech-mom\"",
  "currentDefault": {
    "id": "conn_25a3b1049990",
    "name": "tech-mom",
    "workspace": "Tally Account"
  },
  "allConnections": [
    {
      "id": "conn_25a3b1049990",
      "name": "tech-mom",
      "isDefault": true
    },
    {
      "id": "conn_c9c4c24cf41a",
      "name": "dev adnan",
      "isDefault": false
    }
  ]
}
```

---

## 🔀 Connection Routing Strategies

You can route tool calls to specific Tally accounts in three ways:

### Strategy 1: Default Connection (No Parameters)

Uses the first connection in the list (or the one you switched to).

```json
{
  "name": "list_forms",
  "arguments": {
    "limit": 10
  }
}
```

**Use case:** Quick access when working with one account primarily.

---

### Strategy 2: By Connection Name (Per-Call)

Add `_connectionName` to route a specific call to a named account.

```json
{
  "name": "create_new_form",
  "arguments": {
    "_connectionName": "tech-mom",
    "title": "Customer Feedback Form"
  }
}
```

**Use case:** When you need to create forms in different accounts without switching defaults.

---

### Strategy 3: By Connection ID (Per-Call)

Add `_connectionId` for precise routing.

```json
{
  "name": "list_forms",
  "arguments": {
    "_connectionId": "conn_c9c4c24cf41a",
    "limit": 10
  }
}
```

**Use case:** Programmatic access when you have connection IDs stored.

---

## 📋 Available Tally Tools (26 total)

### Form Management
- `create_new_form` - Create a new form
- `load_form` - Load form structure and content
- `save_form` - Save and publish forms
- `list_forms` - List all forms in workspace
- `set_form_title` - Update form title

### Content Creation & Editing
- `create_blocks` - Add questions and content blocks
- `update_text` - Update text with HTML formatting
- `configure_blocks` - Configure block properties (required, placeholders, validation, etc.)

### Layout & Organization
- `move_blocks` - Move individual blocks
- `reposition_questions` - Move/swap entire questions
- `reposition_pages` - Reorder form pages
- `set_column_layout` - Create multi-column layouts
- `remove_blocks` - Delete specific blocks
- `remove_questions` - Delete entire questions
- `remove_pages` - Delete entire pages

### Logic & Behavior
- `apply_logic` - Add conditional logic, calculations, page jumps
- `update_settings` - Configure form settings (progress bar, close date, etc.)

### Styling
- `update_styling` - Customize theme, colors, fonts
- `inspect_custom_css` - Get CSS selector reference
- `update_custom_css` - Add custom CSS (requires Tally Pro)
- `extract_brand` - Extract styling from a website

### Data & Analytics
- `fetch_submissions` - Get form responses
- `fetch_insights` - Get form analytics (requires permissions)

### Workspace
- `list_workspaces` - List available workspaces

### Documentation
- `search_documentation` - Search Tally help docs

---

## ⚙️ Configuration for MCP Clients

### Kiro IDE

Create or update `.kiro/settings/mcp.json`:

```json
{
  "mcpServers": {
    "tally-gateway": {
      "command": "node",
      "args": ["-e", "console.log(JSON.stringify({result:{}}))"],
      "url": "http://localhost:3000/mcp",
      "disabled": false
    }
  }
}
```

After saving, reconnect the MCP server from the Kiro MCP Server view.

---

### Claude Desktop

**macOS:** `~/Library/Application Support/Claude/claude_desktop_config.json`  
**Windows:** `%APPDATA%\Claude\claude_desktop_config.json`

```json
{
  "mcpServers": {
    "tally-gateway": {
      "command": "node",
      "args": ["-e", "console.log(JSON.stringify({result:{}}))"],
      "url": "http://localhost:3000/mcp"
    }
  }
}
```

Restart Claude Desktop after configuration.

---

## 📝 Example Workflows

### Workflow 1: List Connections and Switch

```javascript
// 1. See all connected accounts
await callTool('gateway_list_connections', {});

// 2. Switch to a specific account
await callTool('gateway_switch_connection', {
  connectionName: 'tech-mom'
});

// 3. All future calls now use "tech-mom" by default
await callTool('list_forms', {});
```

---

### Workflow 2: Create Form in Specific Account

```javascript
// Create form in "dev adnan" account (without switching default)
await callTool('create_new_form', {
  _connectionName: 'dev adnan',
  title: 'Product Feedback Survey'
});

// Add questions
await callTool('create_blocks', {
  _connectionName: 'dev adnan',
  groups: [
    {
      blocks: [
        { type: 'TITLE', html: 'What is your name?' },
        { type: 'INPUT_TEXT', placeholder: 'John Doe' }
      ]
    }
  ]
});

// Publish
await callTool('save_form', {
  _connectionName: 'dev adnan',
  status: 'PUBLISHED'
});
```

---

### Workflow 3: Work with Multiple Accounts

```javascript
// Create form in Account A
await callTool('create_new_form', {
  _connectionName: 'Personal',
  title: 'Personal Survey'
});

// Create form in Account B (same session)
await callTool('create_new_form', {
  _connectionName: 'Business',
  title: 'Customer Feedback'
});

// Fetch submissions from both accounts
const personalForms = await callTool('list_forms', {
  _connectionName: 'Personal'
});

const businessForms = await callTool('list_forms', {
  _connectionName: 'Business'
});
```

---

## 🚀 Getting Started

### 1. Start the Gateway
```bash
npm run dev
```

Gateway runs at `http://localhost:3000`

### 2. Connect Your First Account

Visit `http://localhost:3000` and click **"Connect Tally Account"**

### 3. Add to MCP Client

Configure your MCP client (Kiro/Claude Desktop) to point to `http://localhost:3000/mcp`

### 4. Start Using Tools

```javascript
// List your connections
await callTool('gateway_list_connections', {});

// Create your first form
await callTool('create_new_form', {
  title: 'My First Form'
});
```

---

## 🎯 Real Example: Form Created in "tech-mom" Account

**Connection:** tech-mom (ID: conn_25a3b1049990)  
**Form:** Tech Mom's Contact Form  
**Form ID:** EkoA9q  
**URL:** https://tally.so/r/EkoA9q  
**Status:** Published  
**Blocks:** 11 (heading, text, 4 questions)  
**Styling:** Custom pink theme (#ec4899)

This form was created using:
1. `gateway_switch_connection` to set "tech-mom" as default
2. `create_new_form` to create the form
3. `create_blocks` to add questions
4. `update_styling` to apply custom styling
5. `save_form` to publish

---

## 📌 Important Notes

- **Connection Names**: Case-insensitive ("Tech-Mom", "tech-mom", "TECH-MOM" all work)
- **Auto-removal**: `_connectionName` and `_connectionId` are automatically stripped before calling Tally's API
- **Error Messages**: If a connection doesn't exist, you'll get a helpful error listing available connections
- **Gateway Must Be Running**: The Next.js dev server must be running for MCP clients to connect
- **Default Persistence**: The default connection (set via `gateway_switch_connection`) persists by reordering the connections array

---

## 🔍 Troubleshooting

**Tool not found:**
- Ensure the gateway is running: `npm run dev`
- Reconnect your MCP client to refresh the tool list

**Connection not working:**
- Check connection status: `gateway_list_connections`
- Re-authenticate if status is "auth_required"

**Wrong account being used:**
- Call `gateway_list_connections` to see current default
- Use `_connectionName` to override for specific calls
- Call `gateway_switch_connection` to change the default

---

## 🎯 Next Steps

- Add more Tally accounts via `http://localhost:3000`
- Explore form creation tools: `create_new_form`, `create_blocks`
- Set up conditional logic: `apply_logic`
- Customize styling: `update_styling`
- Fetch responses: `fetch_submissions`

---

**For detailed OAuth setup, see:** [TALLY_OAUTH_SETUP.md](./TALLY_OAUTH_SETUP.md)
