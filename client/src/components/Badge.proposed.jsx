// PROPOSED replacement for components/Badge.jsx. Written without seeing the original: compare it with yours first.
// Keeps the rule from CLAUDE.md section 4 (every screen with simulated data carries the label); only the look changes.
export default function Badge({ source }) {
  const live = source === 'mcp';
  return <span className="tag">{live ? 'Live via Swiggy MCP' : 'Simulated'}</span>;
}
