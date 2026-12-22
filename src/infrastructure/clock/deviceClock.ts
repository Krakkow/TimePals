import type { DeviceClock } from '../../application/ports.ts';
import { time } from '../../domain/time/time.ts';

export function createDeviceClock(): DeviceClock {
  return {
    now() {
      const d = new Date();
      const h = d.getHours() % 12;
      return time(h === 0 ? 12 : h, d.getMinutes());
    },
    seed() {
      return Math.floor(Math.random() * 2 ** 31);
    },
    browserLanguages() {
      return navigator.languages.length > 0 ? navigator.languages : [navigator.language];
    },
  };
}
