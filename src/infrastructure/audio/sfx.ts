// Sound effects synthesised with Web Audio: no files, no network (ADR-018, NFR-011).
// Wrong answers in Bands B/C use the soft, neutral "tryAgainGentle" (TD-1); the UI never
// plays it for Band A.
import type { SfxName, SfxPlayer } from '../../application/ports.ts';

type Note = { f: number; at: number; dur: number; gain?: number };

const SOUNDS: Record<SfxName, Note[]> = {
  correct: [
    { f: 660, at: 0, dur: 0.12 },
    { f: 880, at: 0.1, dur: 0.18 },
  ],
  tryAgainGentle: [
    { f: 392, at: 0, dur: 0.16, gain: 0.08 },
    { f: 349, at: 0.14, dur: 0.22, gain: 0.07 },
  ],
  celebrate: [
    { f: 523, at: 0, dur: 0.12 },
    { f: 659, at: 0.12, dur: 0.12 },
    { f: 784, at: 0.24, dur: 0.12 },
    { f: 1047, at: 0.36, dur: 0.3 },
  ],
  tap: [{ f: 520, at: 0, dur: 0.05, gain: 0.05 }],
  sticker: [
    { f: 784, at: 0, dur: 0.1 },
    { f: 988, at: 0.1, dur: 0.1 },
    { f: 1175, at: 0.2, dur: 0.25 },
  ],
};

export function createSfxPlayer(isEnabled: () => boolean): SfxPlayer {
  let ctx: AudioContext | null = null;
  return {
    play(name) {
      if (!isEnabled()) {
        return;
      }
      try {
        ctx ??= new AudioContext();
        if (ctx.state === 'suspended') {
          void ctx.resume();
        }
        const now = ctx.currentTime;
        for (const n of SOUNDS[name]) {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.value = n.f;
          const peak = n.gain ?? 0.12;
          gain.gain.setValueAtTime(0.0001, now + n.at);
          gain.gain.exponentialRampToValueAtTime(peak, now + n.at + 0.02);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + n.at + n.dur);
          osc.connect(gain).connect(ctx.destination);
          osc.start(now + n.at);
          osc.stop(now + n.at + n.dur + 0.05);
        }
      } catch {
        // Audio is optional.
      }
    },
  };
}
