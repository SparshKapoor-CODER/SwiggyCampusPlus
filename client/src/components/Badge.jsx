export default function Badge({ source = 'mock' }) {
  const live = source === 'mcp';
  return <span className="tag">{live ? 'Live via Swiggy MCP' : 'Simulated'}</span>;
}