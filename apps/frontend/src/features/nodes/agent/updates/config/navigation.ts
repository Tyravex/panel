export const agentUpdatesPath = "/admin/updates/agents";
export const agentUpdatePath = (nodeId: string) =>
  `${agentUpdatesPath}/${encodeURIComponent(nodeId)}`;
