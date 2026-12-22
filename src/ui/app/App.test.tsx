// Component journey: first launch → band → home → practice question (J1 light, AC-020, AC-007).
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { memoryServices } from '../../../tests/unit/ui/helpers.ts';
import { App } from './App.tsx';

afterEach(cleanup);

describe('App', () => {
  it('asks for the band first, then saves it', async () => {
    const { services, saved } = memoryServices();
    render(<App services={services} />);
    expect(screen.getByText('How old are you?')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: /7–9/u }));
    expect(screen.getByText('Where shall we go?')).toBeTruthy();
    expect(saved()?.settings.band).toBe('B');
    expect(document.documentElement.lang).toBe('en');
  });

  it('defaults to Hebrew right-to-left when the browser lists Hebrew (UD-14)', () => {
    const { services } = memoryServices(null, ['en-US', 'he-IL']);
    render(<App services={services} />);
    expect(document.documentElement.lang).toBe('he');
    expect(document.documentElement.dir).toBe('rtl');
  });

  it('restores a saved band on the next launch', async () => {
    const first = memoryServices();
    const { unmount } = render(<App services={first.services} />);
    await userEvent.click(screen.getByRole('button', { name: /7–9/u }));
    unmount();
    const { services } = memoryServices(first.saved());
    render(<App services={services} />);
    const main = screen.getByRole('main');
    expect(within(main).getByText('Where shall we go?')).toBeTruthy();
  });
});
