// @vitest-environment jsdom
import { beforeEach, afterEach, expect, it, vi } from "vitest";
import {
  cleanup,
  render,
  screen,
  fireEvent,
  waitFor,
} from "@testing-library/react";
import { useAuthStore } from "@/shared/session/model/auth.store";
import type { User } from "@/entities/User";
import { AvatarSettings } from "../AvatarSettings";
const mocks = vi.hoisted(() => ({
  upload: vi.fn(),
  remove: vi.fn(),
  markSaved: vi.fn(),
}));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("../../api/avatar.api", () => ({
  uploadAvatar: mocks.upload,
  removeAvatar: mocks.remove,
}));
vi.mock("@/shared/lib/unsaved-changes/useUnsavedChanges", () => ({
  useUnsavedChanges: () => ({ markSaved: mocks.markSaved }),
}));
vi.mock("@/shared/store/user", () => ({
  useUser: { getState: () => ({ setUser: vi.fn() }) },
}));
beforeEach(() => {
  vi.clearAllMocks();
  URL.createObjectURL = vi.fn().mockReturnValue("blob:preview");
  URL.revokeObjectURL = vi.fn();
  useAuthStore.setState({
    user: { id: 7, username: "admin", avatar: null } as User,
    sessionVersion: 0,
  });
});
afterEach(() => {
  cleanup();
  useAuthStore.setState({ user: null });
});
it("uploads a selected picture, updates the account and releases its preview", async () => {
  mocks.upload.mockResolvedValue({
    id: 7,
    avatar: "data:image/webp;base64,eA==",
  });
  render(<AvatarSettings />);
  fireEvent.change(screen.getByLabelText("profile.avatar.choose"), {
    target: { files: [new File(["png"], "avatar.png", { type: "image/png" })] },
  });
  fireEvent.click(screen.getByRole("button", { name: "profile.avatar.save" }));
  await waitFor(() =>
    expect(useAuthStore.getState().user?.avatar).toBe(
      "data:image/webp;base64,eA==",
    ),
  );
  expect(mocks.markSaved).toHaveBeenCalled();
  expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:preview");
});
it("rejects unsupported files before uploading", () => {
  render(<AvatarSettings />);
  fireEvent.change(screen.getByLabelText("profile.avatar.choose"), {
    target: {
      files: [new File(["svg"], "avatar.svg", { type: "image/svg+xml" })],
    },
  });
  expect(screen.getByRole("alert").textContent).toBe("profile.avatar.invalid");
  expect(mocks.upload).not.toHaveBeenCalled();
});

it("previews a dropped picture without uploading it automatically", () => {
  render(<AvatarSettings />);
  const zone = screen.getByTestId("avatar-dropzone");
  fireEvent.dragEnter(zone, { dataTransfer: { types: ["Files"] } });
  expect(screen.getByText("profile.avatar.dropHere")).toBeTruthy();
  fireEvent.drop(zone, {
    dataTransfer: {
      files: [new File(["picture"], "my-picture.webp", { type: "image/webp" })],
    },
  });
  expect(screen.getByText("my-picture.webp")).toBeTruthy();
  expect(screen.getByText("profile.avatar.pending")).toBeTruthy();
  expect(
    screen
      .getByRole("img", { name: "profile.avatar.preview" })
      .getAttribute("src"),
  ).toBe("blob:preview");
  expect(mocks.upload).not.toHaveBeenCalled();
});

it("cancels the pending picture and releases its preview", () => {
  render(<AvatarSettings />);
  fireEvent.change(screen.getByLabelText("profile.avatar.choose"), {
    target: { files: [new File(["png"], "avatar.png", { type: "image/png" })] },
  });
  fireEvent.click(
    screen.getByRole("button", { name: "profile.avatar.cancel" }),
  );
  expect(screen.queryByText("avatar.png")).toBeNull();
  expect(
    screen.queryByRole("img", { name: "profile.avatar.preview" }),
  ).toBeNull();
  expect(
    (
      screen.getByRole("button", {
        name: "profile.avatar.save",
      }) as HTMLButtonElement
    ).disabled,
  ).toBe(true);
  expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:preview");
  expect(mocks.upload).not.toHaveBeenCalled();
});

it("rejects dropping multiple files instead of uploading an arbitrary picture", () => {
  render(<AvatarSettings />);
  fireEvent.drop(screen.getByTestId("avatar-dropzone"), {
    dataTransfer: {
      files: [
        new File(["a"], "a.png", { type: "image/png" }),
        new File(["b"], "b.png", { type: "image/png" }),
      ],
    },
  });
  expect(screen.getByRole("alert").textContent).toBe("profile.avatar.invalid");
  expect(
    (
      screen.getByRole("button", {
        name: "profile.avatar.save",
      }) as HTMLButtonElement
    ).disabled,
  ).toBe(true);
});
