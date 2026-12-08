import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

const mocks = vi.hoisted(() => ({ useStore: vi.fn() }));
vi.mock('@/lib/store', () => ({ useStore: mocks.useStore }));
vi.mock('@/components/AccountDataCard', () => ({ default: () => null }));

import Profile from '@/components/views/Profile';

const store = (over: Record<string, unknown> = {}) => ({
  email: 'user@example.com', profileName: 'Jane Smith', profileTitle: 'Engineer', resumeText: 'cv',
  darkMode: false, isPro: false, isTrialing: false, trialDaysLeft: 0, subscription: null,
  dispatch: vi.fn().mockResolvedValue(true), accountId: 'u1', ...over,
});

beforeEach(() => mocks.useStore.mockReset());

describe('Profile', () => {
  it('shows values saved elsewhere (e.g. the setup wizard) instead of stale form text', () => {
    mocks.useStore.mockReturnValue(store());
    const { rerender } = render(<Profile />);
    expect(screen.getByLabelText('Full Name')).toHaveValue('Jane Smith');

    mocks.useStore.mockReturnValue(store({ profileName: 'Jane Doe', profileTitle: 'Designer' }));
    rerender(<Profile />);
    expect(screen.getByLabelText('Full Name')).toHaveValue('Jane Doe');
    expect(screen.getByLabelText('Job Title / Field')).toHaveValue('Designer');
    expect(screen.getByRole('button', { name: /save changes/i })).toBeDisabled();
  });
});
