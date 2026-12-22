// Clocky (Hebrew: שְׁעוֹנִי), an original mascot made for this app (FR-110; name chosen by the user
// 2026-12-22, OQ-17): a round seed-shaped buddy with a leaf sprout and a tiny clock on its tummy.
// Still while a question waits (FR-112); static poses with reduced motion (FR-115).
import type { MascotIntensity } from '../../domain/types.ts';
import styles from './Mascot.module.css';

export type MascotMood = 'idle' | 'talk' | 'hint' | 'celebrate' | 'think';

export interface MascotProps {
  mood: MascotMood;
  intensity: MascotIntensity;
  line?: string | undefined;
  size?: number;
}

export function Mascot({ mood, intensity, line, size = 120 }: MascotProps) {
  if (intensity === 'off') {
    return line === undefined ? null : (
      <p className={styles['lineOnly']} role="status">
        {line}
      </p>
    );
  }
  const scale = intensity === 'subtle' ? 0.5 : 1;
  const px = Math.round(size * scale);
  return (
    <div className={`${styles['wrap']} ${styles[mood] ?? ''}`} data-mood={mood}>
      <svg
        className={styles['body']}
        width={px}
        height={px}
        viewBox="0 0 120 120"
        aria-hidden="true"
      >
        <path className={styles['leaf']} d="M60 22 C 58 10, 66 4, 78 6 C 76 16, 70 22, 60 22 Z" />
        <path className={styles['stem']} d="M60 30 C 60 26, 60 24, 60 21" />
        <ellipse className={styles['shadow']} cx="60" cy="112" rx="30" ry="5" />
        <path
          className={styles['skin']}
          d="M60 26 C 88 26, 104 50, 104 72 C 104 96, 84 108, 60 108 C 36 108, 16 96, 16 72 C 16 50, 32 26, 60 26 Z"
        />
        <ellipse className={styles['cheek']} cx="34" cy="70" rx="7" ry="4.5" />
        <ellipse className={styles['cheek']} cx="86" cy="70" rx="7" ry="4.5" />
        <g className={styles['eyes']}>
          <ellipse cx="45" cy="58" rx="6" ry="7.5" />
          <ellipse cx="75" cy="58" rx="6" ry="7.5" />
          <circle className={styles['glint']} cx="47" cy="55" r="2" />
          <circle className={styles['glint']} cx="77" cy="55" r="2" />
        </g>
        <path
          className={styles['mouth']}
          d={mood === 'celebrate' ? 'M50 72 Q60 84 70 72 Z' : 'M52 73 Q60 79 68 73'}
        />
        <circle className={styles['tummy']} cx="60" cy="92" r="11" />
        <line className={styles['tummyHand']} x1="60" y1="92" x2="60" y2="84.5" />
        <line className={styles['tummyHand']} x1="60" y1="92" x2="65" y2="93" />
        <path
          className={styles['arm']}
          d={mood === 'celebrate' ? 'M18 70 Q8 54 12 44' : 'M18 78 Q10 84 12 92'}
        />
        <path
          className={styles['arm']}
          d={
            mood === 'celebrate'
              ? 'M102 70 Q112 54 108 44'
              : mood === 'hint'
                ? 'M102 74 Q114 66 116 56'
                : 'M102 78 Q110 84 108 92'
          }
        />
      </svg>
      {line !== undefined && (
        <p className={styles['bubble']} role="status">
          {line}
        </p>
      )}
    </div>
  );
}
