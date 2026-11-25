import { create } from 'zustand';

/**
 * Free / Pro. Stub until Google Play Billing (Phase 3): everyone starts free; debug builds can
 * switch Pro on from the Me tab to test locked features. Not saved between app starts yet.
 */
interface PremiumState {
  isPro: boolean;
  setPro: (pro: boolean) => void;
}

export const usePremium = create<PremiumState>((set) => ({
  isPro: false,
  setPro: (isPro) => set({ isPro }),
}));

/** Features that need Pro (shown with a lock; tapping opens the Paywall). */
export const PRO_EXPORT_HEIGHTS: readonly number[] = [2160];
