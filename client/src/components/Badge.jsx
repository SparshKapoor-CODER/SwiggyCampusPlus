// Honest labelling: "Simulated" for mock data/steps, "Live via Swiggy MCP" for anything fetched through MCP.
export default function Badge({ source = 'mock' }) {
  const live = source === 'mcp';
  return (
    <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${live ? 'bg-green-100 text-green-800' : 'bg-tint text-swiggy'}`}>
      {live ? 'Live via Swiggy MCP' : 'Simulated'}
    </span>
  );
}
