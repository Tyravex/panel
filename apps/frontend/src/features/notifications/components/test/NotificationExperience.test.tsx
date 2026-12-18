// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createDefaultNotificationPreferences } from "@shared/types";
import { NotificationPreview } from "../experience/NotificationPreview";
import { NotificationPresets } from "../experience/NotificationPresets";
import { NotificationSoundSettings } from "../experience/NotificationSoundSettings";
import { NotificationQuietHours } from "../experience/NotificationQuietHours";
import { usePrivacyMode } from "@/shared/privacy/model/privacyMode.store";
const mocks = vi.hoisted(() => ({ sound: vi.fn() }));
vi.mock("../../lib/notificationSound", () => ({
  playNotificationSound: mocks.sound,
}));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: "en" } }),
}));
vi.mock("@/shared/ui/timezone-select/TimezoneSelect", () => ({
  TimezoneSelect: ({
    value,
    onChange,
  }: {
    value: string;
    onChange(value: string): void;
  }) => (
    <select
      aria-label="timeZone"
      value={value}
      onChange={(event) => onChange(event.target.value)}
    >
      <option value="UTC">UTC</option>
      <option value="Europe/Warsaw">Europe/Warsaw</option>
    </select>
  ),
}));
const tr = (key: string) =>
  `userSettings.notificationPreferences.experience.${key}`;
beforeEach(() => {
  vi.clearAllMocks();
  usePrivacyMode.setState({ enabled: false, hideEmails: false });
});
afterEach(cleanup);
it("previews use sample content and title-only toasts without sending or playing anything", () => {
  render(
    <NotificationPreview
      value={{ ...createDefaultNotificationPreferences(), hideContent: true }}
    />,
  );
  expect(screen.queryByText(tr("preview.sampleResource"))).toBeNull();
  expect(screen.getByText(tr("preview.hidden"))).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: tr("preview.inbox") }));
  expect(screen.getByText(tr("preview.sampleResource"))).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: tr("preview.email") }));
  expect(screen.getByText(tr("preview.emailBody"))).toBeTruthy();
  expect(mocks.sound).not.toHaveBeenCalled();
});
it("preview hides toast details when Privacy mode is active", () => {
  usePrivacyMode.setState({ enabled: true });
  render(
    <NotificationPreview value={createDefaultNotificationPreferences()} />,
  );
  expect(screen.queryByText(tr("preview.sampleResource"))).toBeNull();
});
it("a preset only returns a draft and respects inherited/disabled service controls", () => {
  const onChange = vi.fn();
  const value = createDefaultNotificationPreferences();
  const view = render(
    <NotificationPresets value={value} disabled={false} onChange={onChange} />,
  );
  fireEvent.click(
    screen.getByRole("button", { name: tr("presets.important") }),
  );
  expect(onChange).toHaveBeenCalledWith(
    expect.objectContaining({ showSuccess: false }),
  );
  view.rerender(
    <NotificationPresets value={value} disabled onChange={onChange} />,
  );
  fireEvent.click(screen.getByRole("button", { name: tr("presets.all") }));
  expect(onChange).toHaveBeenCalledTimes(1);
});
it("sound preview is explicit and uses the selected local tone and volume", () => {
  const value = {
      ...createDefaultNotificationPreferences(),
      sound: { tone: "chime" as const, volume: 60 },
    },
    onChange = vi.fn();
  render(
    <NotificationSoundSettings
      value={value}
      disabled={false}
      onChange={onChange}
    />,
  );
  expect(mocks.sound).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: tr("sound.preview") }));
  expect(mocks.sound).toHaveBeenCalledWith({ tone: "chime", volume: 60 }, true);
  expect(screen.getAllByRole("option")).toHaveLength(9);
  fireEvent.change(screen.getByRole("combobox"), {
    target: { value: "sparkle" },
  });
  expect(onChange).toHaveBeenCalledWith(
    expect.objectContaining({ sound: { tone: "sparkle", volume: 60 } }),
  );
  fireEvent.change(screen.getByRole("slider"), { target: { value: "20" } });
  expect(onChange).toHaveBeenCalledWith(
    expect.objectContaining({ sound: { tone: "chime", volume: 20 } }),
  );
});
it("quiet-hour changes preserve the last selected starting day and the chosen timezone", () => {
  const value = createDefaultNotificationPreferences();
  value.quietHours = { ...value.quietHours, enabled: true, days: [5] };
  const onChange = vi.fn();
  render(
    <NotificationQuietHours
      value={value}
      disabled={false}
      onChange={onChange}
    />,
  );
  expect(
    (
      screen.getByRole("button", {
        name: tr("quiet.day5"),
      }) as HTMLButtonElement
    ).disabled,
  ).toBe(true);
  fireEvent.click(screen.getByRole("button", { name: tr("quiet.day6") }));
  expect(onChange).toHaveBeenCalledWith(
    expect.objectContaining({
      quietHours: expect.objectContaining({ days: [5, 6] }),
    }),
  );
  fireEvent.change(screen.getByLabelText("timeZone"), {
    target: { value: "Europe/Warsaw" },
  });
  expect(onChange).toHaveBeenCalledWith(
    expect.objectContaining({
      quietHours: expect.objectContaining({ timeZone: "Europe/Warsaw" }),
    }),
  );
});
