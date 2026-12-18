// @vitest-environment jsdom
import { beforeEach, afterEach, expect, it, vi } from "vitest";
import { NOTIFICATION_SOUND_TONES } from "@shared/types";
import { notificationSounds } from "../../config/notificationSounds";
let sound: typeof import("../notificationSound").playNotificationSound;
const mocks = vi.hoisted(() => ({
  frequency: vi.fn(),
  gain: vi.fn(),
  ramp: vi.fn(),
  start: vi.fn(),
  stop: vi.fn(),
  close: vi.fn(),
  resume: vi.fn(),
}));
beforeEach(async () => {
  vi.resetModules();
  vi.clearAllMocks();
  mocks.resume.mockResolvedValue(undefined);
  mocks.close.mockResolvedValue(undefined);
  Object.defineProperty(navigator, "userActivation", {
    value: { hasBeenActive: true },
    configurable: true,
  });
  vi.stubGlobal(
    "AudioContext",
    class {
      currentTime = 10;
      destination = {};
      createOscillator() {
        return {
          type: "sine",
          frequency: { setValueAtTime: mocks.frequency },
          connect: vi.fn(),
          start: mocks.start,
          stop: mocks.stop,
          onended: null,
        };
      }
      createGain() {
        return {
          gain: {
            setValueAtTime: mocks.gain,
            exponentialRampToValueAtTime: mocks.ramp,
          },
          connect: vi.fn(),
        };
      }
      resume = mocks.resume;
      close = mocks.close;
    },
  );
  sound = (await import("../notificationSound")).playNotificationSound;
});
afterEach(() => vi.unstubAllGlobals());
it("plays only explicit local tones with bounded gain and duration", async () => {
  sound({ tone: "chime", volume: 60 }, true);
  await Promise.resolve();
  expect(mocks.frequency.mock.calls).toEqual([
    [660, 10],
    [880, 10.14],
  ]);
  expect(mocks.gain).toHaveBeenCalledWith(0.06, 10);
  expect(mocks.stop).toHaveBeenCalledWith(10.3);
});
it("does not allocate audio for zero volume or without prior user interaction", () => {
  sound({ tone: "soft", volume: 0 }, true);
  Object.defineProperty(navigator, "userActivation", {
    value: { hasBeenActive: false },
    configurable: true,
  });
  sound({ tone: "soft", volume: 35 }, true);
  expect(mocks.resume).not.toHaveBeenCalled();
});
it("throttles repeated live sounds while keeping an explicit preview available", () => {
  sound();
  sound();
  expect(mocks.resume).toHaveBeenCalledTimes(1);
  sound({ tone: "pulse", volume: 35 }, true);
  expect(mocks.resume).toHaveBeenCalledTimes(2);
});

it.each(NOTIFICATION_SOUND_TONES)(
  "plays the %s preset with bounded frequencies, gain and duration",
  async (tone) => {
    sound({ tone, volume: 100 }, true);
    await Promise.resolve();
    expect(mocks.start).toHaveBeenCalledOnce();
    const stop = mocks.stop.mock.calls[0][0];
    expect(stop).toBeGreaterThan(10);
    expect(stop).toBeLessThanOrEqual(10.5);
    for (const [frequency, at] of mocks.frequency.mock.calls) {
      expect(frequency).toBeGreaterThanOrEqual(300);
      expect(frequency).toBeLessThanOrEqual(1500);
      expect(at).toBeGreaterThanOrEqual(10);
      expect(at).toBeLessThan(stop);
    }
    for (const [gain] of mocks.gain.mock.calls)
      expect(gain).toBeLessThanOrEqual(0.1);
  },
);

it("keeps every selectable preset distinct and rejects nonfinite volume before allocating audio", () => {
  expect(
    new Set(
      Object.values(notificationSounds).map((value) => JSON.stringify(value)),
    ).size,
  ).toBe(NOTIFICATION_SOUND_TONES.length);
  sound({ tone: "ping", volume: NaN }, true);
  sound({ tone: "bell", volume: Infinity }, true);
  expect(mocks.resume).not.toHaveBeenCalled();
});
