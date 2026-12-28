# Blood Bank for agents

## Install the skill

In a Blood Bank checkout, copy the folder `skills/blood-bank` to the project's `.claude/skills/` for Claude Code or `.agents/skills/` for Codex. The only required file is [SKILL.md](../skills/blood-bank/SKILL.md). A running Blood Bank site also serves it at `/SKILL.md`. Review it before installing. Start a new session and ask “Use Blood Bank to find a Redis client for my Blood compiler and link its manifest.”

## Add the optional local MCP server

Node 22 or newer runs [server.mjs](server.mjs) without npm packages, credentials, or a listening port. Register this stdio server with an MCP client using an absolute path to the checkout.

```json
{
  "mcpServers": {
    "blood-bank": {
      "command": "node",
      "args": ["/absolute/path/to/blood-bank/mcp/server.mjs"]
    }
  }
}
```

The default source is the adjacent checkout's `data/catalog.json`. For a standalone copy of the script, append `"--file", "/absolute/path/to/catalog.json"` to the arguments or use `"--url", "https://blood-bank.org/api/v1/index.json"` once deployed. To test a local preview, supply its loopback HTTP URL ending in `/api/v1/index.json`. Sources are fixed at startup. The server never forwards queries to the website.

| Tool | Arguments | Returns |
| --- | --- | --- |
| search_packages | query, optional limit 1–20 | Ranked package IDs and descriptions |
| get_package | id | Repository metadata and latest indexed manifest |
| list_versions | id | Indexed tags and full commit SHAs |
| get_version | id, ref | Dependencies, declarations and manifest for a tag or full SHA |

All tools return text JSON and structured content. A snapshot older than one day is marked stale. Refreshes occur on demand every five minutes. A failed refresh preserves the prior in-memory snapshot and flags both stale and refresh_failed. With no snapshot, calls return an error. Remote reads time out after ten seconds, reject redirects, and accept a maximum of 16 MiB per catalog. Run `node --test tests/mcp.test.mjs` from the project root for protocol tests.
