import type { NotificationSoundSettings } from "@shared/types";
import { notificationSounds } from "../config/notificationSounds";
let lastPlayed = 0;
/** Local, bounded oscillator tones. Preview requires a user gesture and never sends an event. */
export function playNotificationSound(
  settings: NotificationSoundSettings = { tone: "soft", volume: 35 },
  preview = false,
): void {
  if (
    (!preview && Date.now() - lastPlayed < 1500) ||
    !Number.isFinite(settings.volume) ||
    settings.volume <= 0
  )
    return;
  if (
    !navigator.userActivation?.hasBeenActive ||
    typeof AudioContext === "undefined"
  )
    return;
  if (!preview) lastPlayed = Date.now();
  try {
    const context = new AudioContext();
    const oscillator = context.createOscillator(),
      gain = context.createGain();
    const volume = (Math.min(100, Math.max(0, settings.volume)) / 100) * 0.1;
    const preset = notificationSounds[settings.tone] ?? notificationSounds.soft;
    const duration = preset.duration;
    oscillator.type = preset.waveform;
    for (const [offset, frequency] of preset.notes)
      oscillator.frequency.setValueAtTime(
        frequency,
        context.currentTime + offset,
      );
    gain.gain.setValueAtTime(volume, context.currentTime);
    for (const [offset, multiplier] of preset.pulses ?? [])
      gain.gain.setValueAtTime(
        Math.max(0.001, volume * multiplier),
        context.currentTime + offset,
      );
    gain.gain.exponentialRampToValueAtTime(
      0.001,
      context.currentTime + duration,
    );
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.onended = () => {
      void context.close().catch(() => undefined);
    };
    void context
      .resume()
      .then(() => {
        oscillator.start();
        oscillator.stop(context.currentTime + duration);
      })
      .catch(() => {
        void context.close().catch(() => undefined);
      });
  } catch {
    /* Audio availability never affects notification delivery. */
  }
}
