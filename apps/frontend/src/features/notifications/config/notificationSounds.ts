import type { NotificationSoundSettings } from "@shared/types";

type SoundPreset = {
  waveform: OscillatorType;
  duration: number;
  notes: readonly (readonly [offsetSeconds: number, frequencyHz: number])[];
  pulses?: readonly (readonly [
    offsetSeconds: number,
    gainMultiplier: number,
  ])[];
};

/** Local synthesis keeps the sound catalogue independent of downloads and third-party tracking. */
export const notificationSounds: Record<
  NotificationSoundSettings["tone"],
  SoundPreset
> = {
  soft: { waveform: "sine", duration: 0.13, notes: [[0, 660]] },
  chime: {
    waveform: "sine",
    duration: 0.3,
    notes: [
      [0, 660],
      [0.14, 880],
    ],
  },
  pulse: {
    waveform: "sine",
    duration: 0.3,
    notes: [[0, 520]],
    pulses: [
      [0.1, 0.01],
      [0.18, 1],
    ],
  },
  ping: { waveform: "sine", duration: 0.18, notes: [[0, 1046]] },
  bell: {
    waveform: "sine",
    duration: 0.45,
    notes: [
      [0, 880],
      [0.1, 1174],
      [0.22, 880],
    ],
    pulses: [
      [0.09, 0.15],
      [0.1, 0.8],
    ],
  },
  sparkle: {
    waveform: "sine",
    duration: 0.4,
    notes: [
      [0, 784],
      [0.09, 988],
      [0.18, 1318],
    ],
    pulses: [
      [0.09, 0.85],
      [0.18, 0.65],
    ],
  },
  digital: {
    waveform: "triangle",
    duration: 0.28,
    notes: [
      [0, 660],
      [0.08, 880],
      [0.16, 660],
    ],
    pulses: [
      [0.07, 0.05],
      [0.08, 0.8],
      [0.15, 0.05],
      [0.16, 0.6],
    ],
  },
  droplet: {
    waveform: "sine",
    duration: 0.24,
    notes: [
      [0, 1174],
      [0.04, 784],
      [0.1, 392],
    ],
  },
  marimba: {
    waveform: "triangle",
    duration: 0.32,
    notes: [
      [0, 523],
      [0.14, 659],
    ],
    pulses: [
      [0.13, 0.05],
      [0.14, 0.75],
    ],
  },
};
