// Single entry point for Swiggy MCP. Every function tries MCP first, then falls back to data/ mock files,
// and returns { data, source: "mcp" | "mock" } so the UI can show the right badge.
// STATUS: MCP is NOT configured yet. Tool names are deliberately not invented: once the server's tool list is known
// (run /mcp in Claude Code, record it in docs/swiggy-mcp-tools.md), implement tryMcp() below. Never log tokens.
import { outlets, menus } from './store.js';

async function tryMcp(/* toolName, args */) {
  if (!process.env.SWIGGY_MCP_URL) return null; // not configured -> caller uses mock
  return null; // TODO(milestone 8): call the real tool once its name and schema are documented
}

export async function searchRestaurants(query = '') {
  const live = await tryMcp('searchRestaurants', { query });
  if (live) return { data: live, source: 'mcp' };
  const q = query.toLowerCase();
  return { data: outlets.filter((o) => o.name.toLowerCase().includes(q)), source: 'mock' };
}

export async function getMenu(outletId) {
  const live = await tryMcp('getMenu', { outletId });
  if (live) return { data: live, source: 'mcp' };
  return { data: menus[outletId] ?? null, source: 'mock' };
}
