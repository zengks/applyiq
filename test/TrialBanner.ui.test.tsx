import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

const mocks = vi.hoisted(() => ({ useStore: vi.fn(), billing: true }));
vi.mock('@/lib/store', () => ({ useStore: mocks.useStore }));
vi.mock('@/lib/stripe/config', () => ({ get BILLING_ENABLED() { return mocks.billing; } }));

import TrialBanner from '@/components/TrialBanner';

const store = (over: Record<string, unknown> = {}) => ({
  showTrialBanner: false, showExpiredBanner: false, trialDaysLeft: 0, trialDaysTotal: 14,
  darkMode: false, dispatch: vi.fn(), ...over,
});

beforeEach(() => { mocks.useStore.mockReset(); mocks.billing = true; });

describe('TrialBanner', () => {
  it('does not ask a trialing subscriber to upgrade again', () => {
    mocks.useStore.mockReturnValue(store({ showTrialBanner: true, trialDaysLeft: 9 }));
    render(<TrialBanner />);
    expect(screen.getByText('9 days left in your free trial')).toBeInTheDocument();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('offers plans after a trial ends only while billing is on', () => {
    mocks.useStore.mockReturnValue(store({ showExpiredBanner: true }));
    const { rerender } = render(<TrialBanner />);
    expect(screen.getByRole('button', { name: /view plans/i })).toBeInTheDocument();

    mocks.billing = false;
    rerender(<TrialBanner />);
    expect(screen.queryByText(/your free trial has ended/i)).toBeNull();
  });
});
