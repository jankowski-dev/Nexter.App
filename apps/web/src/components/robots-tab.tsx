import { TestingPage } from '@/features/testing/testing-page';

/**
 * Composition wrapper for the Trading "Роботы" tab. Keeps the trading feature
 * from importing the testing feature directly; the page implementation and its
 * public export stay in features/testing until routing-level composition.
 */
export function RobotsTab() {
  return <TestingPage />;
}
