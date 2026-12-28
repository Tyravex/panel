// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { api } from "@/shared/api/client";
import { ServiceResourcePresetPicker } from "../ServiceResourcePresetPicker";
vi.mock("@/shared/api/client", () => ({ api: { get: vi.fn() } }));
vi.mock("@/shared/session/model/auth.store", () => ({
  useAuthStore: (selector: (state: unknown) => unknown) =>
    selector({ user: { id: 42, permissions: ["service:read:any"] } }),
}));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
afterEach(cleanup);
it("only copies the selected preset into the draft and makes no save request", async () => {
  const preset = {
    id: "bot",
    name: "Bot small",
    memoryMb: 512,
    cpuPercent: 10,
    diskMb: 1024,
  };
  vi.mocked(api.get).mockResolvedValue({ data: [preset] });
  const onApply = vi.fn();
  render(<ServiceResourcePresetPicker onApply={onApply} />);
  const picker = await screen.findByRole("combobox");
  expect(onApply).not.toHaveBeenCalled();
  fireEvent.change(picker, { target: { value: "bot" } });
  expect(onApply).toHaveBeenCalledWith(preset);
  expect(api.get).toHaveBeenCalledTimes(1);
});
