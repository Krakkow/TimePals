// Tap mode: a hand pointing at a number must not cover that number's tap target.
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Clock } from './Clock.tsx';

afterEach(cleanup);

const labels = { hour: 'hour hand', minute: 'minute hand', number: (n: number) => `number ${n}` };

describe('Clock tap mode', () => {
  it('draws every number button after (above) both hands', () => {
    // 3:10: the minute hand points straight at the 2.
    render(<Clock time={{ h: 3, m: 10 }} label="clock" onTapPart={() => {}} partLabels={labels} />);
    const two = screen.getByRole('button', { name: 'number 2' });
    for (const hand of ['hour hand', 'minute hand']) {
      const el = screen.getByRole('button', { name: hand });
      // DOCUMENT_POSITION_FOLLOWING: the number comes later in paint order.
      expect(el.compareDocumentPosition(two) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
  });
});
