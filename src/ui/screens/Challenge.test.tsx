// Band C (ages 10–13): the challenge home replaces the learning path, and a round can be
// played to the end, saving best score and XP.
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { memoryServices } from '../../../tests/unit/ui/helpers.ts';
import { App } from '../app/App.tsx';

afterEach(cleanup);

async function chooseTeen() {
  const { services, saved } = memoryServices();
  render(<App services={services} />);
  await userEvent.click(screen.getByRole('button', { name: /10–13/u }));
  return saved;
}

describe('Band C challenge track', () => {
  it('shows rank, timer and stages instead of the learning path', async () => {
    await chooseTeen();
    expect(await screen.findByText('Rank: Rookie')).toBeTruthy();
    expect(screen.queryByText('Where shall we go?')).toBeNull();
    expect(screen.getByText('Basics')).toBeTruthy();
    expect(screen.getByText('Tricky clocks')).toBeTruthy();
    // Advanced stages are locked until "Exact minute" is cleared.
    expect(screen.getAllByText(/Clear “Exact minute” to unlock/u)).toHaveLength(2);
    expect(screen.getByText(/Clear “24-hour time” to unlock/u)).toBeTruthy();
    expect(screen.getByText(/Clear “Tricky clocks” to unlock/u)).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'Play' })).toHaveLength(6);
  });

  it('switches the timer off and saves it', async () => {
    const saved = await chooseTeen();
    await userEvent.click(await screen.findByRole('button', { name: /Timer on/u }));
    expect(screen.getByRole('button', { name: /Timer off/u })).toBeTruthy();
    expect(saved()?.challenge.timer).toBe(false);
  });

  it('plays a round of taps to the result and records it', async () => {
    const saved = await chooseTeen();
    await userEvent.click(await screen.findByRole('button', { name: /Timer on/u }));
    const positions = screen.getAllByRole('button', { name: 'Play' })[0] as HTMLElement;
    await userEvent.click(positions);
    for (let i = 0; i < 10; i += 1) {
      const prompt = await screen.findByRole('heading', { level: 2 });
      const text = prompt.textContent ?? '';
      const minutes = /:(\d{2})/u.exec(text);
      const n = minutes === null ? Number(/(\d+)/u.exec(text)?.[1]) : Number(minutes[1]) / 5 || 12;
      await userEvent.click(screen.getByRole('button', { name: String(n) }));
      expect(screen.getByRole('status').textContent).toMatch(/Correct/u);
      await userEvent.click(screen.getByRole('button', { name: 'Next' }));
    }
    expect(await screen.findByText('Round complete')).toBeTruthy();
    expect(screen.getByText('10/10 correct')).toBeTruthy();
    expect(screen.getByText(/New personal best!/u)).toBeTruthy();
    expect(screen.getByText(/Stage cleared/u)).toBeTruthy();
    // Timer off: 10 × 100 plus streak bonuses 10 + 20 + … + 90 = 1450.
    expect(screen.getByText('1450')).toBeTruthy();
    const c = saved()?.challenge;
    expect(c?.stages.parts?.cleared).toBe(true);
    expect(c?.stages.parts?.best).toBeGreaterThan(1000);
    expect(c?.xp).toBe(c?.stages.parts?.best);
  });

  it('shows the answer and worked steps after a miss', async () => {
    await chooseTeen();
    await userEvent.click(await screen.findByRole('button', { name: /Timer on/u }));
    await userEvent.click(screen.getAllByRole('button', { name: 'Play' })[5] as HTMLElement);
    // "Exact minute": answer every question with an impossible typed time or a wrong setting.
    const check = await screen.findByRole('button', { name: 'Check' });
    const keypad = screen.queryByRole('button', { name: ':' });
    if (keypad !== null) {
      for (const k of ['1', '2', ':', '0', '0']) {
        await userEvent.click(screen.getByRole('button', { name: k }));
      }
    }
    await userEvent.click(check);
    expect(screen.getByRole('status').textContent).toMatch(/Not quite\. Answer: \d{1,2}:\d{2}/u);
  });
});
