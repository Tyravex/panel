import { useParams } from "react-router-dom";
import { AgentInventory } from "@/features/nodes/agent/updates/AgentInventory";
import { AgentUpdateDetails } from "@/features/nodes/agent/updates/AgentUpdateDetails";
export function AdminAgentUpdatesPage() {
  const { id } = useParams<{ id: string }>();
  return (
    <div className="mx-auto w-full max-w-[1500px] space-y-5 p-4 sm:p-6">
      {id ? <AgentUpdateDetails key={id} nodeId={id} /> : <AgentInventory />}
    </div>
  );
}
