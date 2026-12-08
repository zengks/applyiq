import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

const mocks = vi.hoisted(() => ({ useStore: vi.fn(), billing: false }));
vi.mock('@/lib/stripe/config', () => ({ get BILLING_ENABLED() { return mocks.billing; } }));
vi.mock('@/lib/store', () => ({ useStore: mocks.useStore }));
vi.mock('@/components/AccountDataCard', () => ({ default: () => null }));

import Profile from '@/components/views/Profile';

const store = (over: Record<string, unknown> = {}) => ({
  email: 'user@example.com', profileName: 'Jane Smith', profileTitle: 'Engineer', resumeText: 'cv',
  darkMode: false, isPro: false, isTrialing: false, trialDaysLeft: 0, subscription: null,
  dispatch: vi.fn().mockResolvedValue(true), accountId: 'u1', ...over,
});

beforeEach(() => { mocks.useStore.mockReset(); mocks.billing = false; });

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

  it('offers no upgrade or billing buttons while billing is switched off', () => {
    mocks.useStore.mockReturnValue(store());
    render(<Profile />);
    expect(screen.queryByRole('button', { name: /upgrade to pro/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /manage billing/i })).toBeNull();
    expect(screen.queryByText(/upgrade to unlock/i)).toBeNull();
  });

  it('offers the upgrade when billing is on', () => {
    mocks.billing = true;
    mocks.useStore.mockReturnValue(store());
    render(<Profile />);
    expect(screen.getByRole('button', { name: /upgrade to pro/i })).toBeInTheDocument();
  });
});
