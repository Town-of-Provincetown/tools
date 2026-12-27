# Agents

Shows people how to connect an AI assistant to the [Data Catalog MCP server](https://github.com/Town-of-Provincetown/data-catalog/blob/production/docs/mcp.md). It is a static page with no build step and no keys.

- The page gives two addresses. A chat app needs the server address. An agent that can send web requests can visit the page itself.
- **Instructions for agents** is plain text in `index.html`, so an agent reads it without running scripts. Keep it there.
- Change the server address in every place it appears. The test fails if two addresses differ.
- The sample answers are fixed facts, read from the server on December 27, 2026.
- The app steps come from each company's help pages on December 27, 2026. These menus change often, so check them when someone reports a problem.
- Run the test with `node --test agents/tests/*.test.mjs`.

## Release

Level: Alpha. It is a new, read-only page. If it is down, the server and the Data Catalog still work. Release it through the direct Alpha route in the [Tools release instructions](../README.md#alpha-promotion).
