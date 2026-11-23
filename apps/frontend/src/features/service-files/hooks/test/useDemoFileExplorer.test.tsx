// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { useDemoFileExplorer } from "../useDemoFileExplorer";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
afterEach(cleanup);

it("keeps folder copying and undo/redo consistent after splitting the explorer model", () => {
  const { result } = renderHook(() =>
    useDemoFileExplorer({ isDemoMode: true }),
  );
  const createFolder = (name: string) => {
    act(() => result.current.openDialog("new-folder"));
    act(() => result.current.setDialogName(name));
    act(() => result.current.submitDialog());
  };
  createFolder("Reports");
  createFolder("Archive");
  const reports = result.current.demoEntries.find(
    (entry) => entry.path === "/Reports",
  );
  expect(reports).toBeDefined();
  act(() => result.current.openTransferDialog("copy", reports!));
  act(() => result.current.setTransferDestination("/Archive"));
  act(() => result.current.submitTransfer());
  expect(
    result.current.demoEntries.some(
      (entry) => entry.path === "/Archive/Reports",
    ),
  ).toBe(true);
  act(() => result.current.restoreHistory("undo"));
  expect(
    result.current.demoEntries.some(
      (entry) => entry.path === "/Archive/Reports",
    ),
  ).toBe(false);
  expect(
    result.current.demoEntries.some((entry) => entry.path === "/Reports"),
  ).toBe(true);
  act(() => result.current.restoreHistory("redo"));
  expect(
    result.current.demoEntries.some(
      (entry) => entry.path === "/Archive/Reports",
    ),
  ).toBe(true);
});

it("does not allow demo filesystem mutations when the mode is disabled", () => {
  const { result } = renderHook(() =>
    useDemoFileExplorer({ isDemoMode: false }),
  );
  act(() => result.current.openDialog("new-folder"));
  expect(result.current.dialog).toBeNull();
});
