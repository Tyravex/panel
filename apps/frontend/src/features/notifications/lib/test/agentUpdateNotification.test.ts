import { expect, it } from "vitest";
import i18n from "@/shared/i18n";
import { notificationPresentation } from "../notificationPresentation";
it("links an Agent release to the node and resolves its built-in translation namespace", () => {
  const view = notificationPresentation({
    id: 1,
    read: false,
    createdAt: "2026-12-28T08:00:00Z",
    content: 'tyravex:agent-update:v1:{"nodeId":"node-1","version":"1.0.1"}',
  });
  expect(view.href).toBe("/admin/updates/agents/node-1");
  expect(i18n.t(view.titleKey, { lng: "pl", ns: view.namespace })).toBe(
    "Aktualizacja agenta węzła",
  );
});
