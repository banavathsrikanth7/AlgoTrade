/**
 * Playwright End-to-End Test Specification for AlgoTrade.
 * Run with: npx playwright test tests/e2e/algotrade.spec.ts (when Playwright browser binaries are installed).
 */
import { test, expect } from '@playwright/test';

test.describe('AlgoTrade E2E User Journeys', () => {
  test('navigates landing page -> stock explorer -> stock details DSA lab', async ({ page }) => {
    await page.goto('http://localhost:3000/');
    await expect(page.getByText('AlgoTrade')).toBeVisible();
    await page.getByRole('link', { name: 'Launch Workspace' }).click();
    await expect(page).toHaveURL(/\/dashboard/);

    await page.getByRole('link', { name: 'Stock Explorer' }).click();
    await expect(page.getByText('Synthetic Stock Explorer')).toBeVisible();
    await page.getByRole('link', { name: 'AURA' }).first().click();
    await expect(page.getByText('C++20 Segment Tree Range Query')).toBeVisible();
  });

  test('executes strategy backtest and multi-strategy comparison', async ({ page }) => {
    await page.goto('http://localhost:3000/backtesting');
    await page.getByRole('button', { name: 'Compare All 3 Strategies' }).click();
    await expect(page.getByText('Multi-Strategy Comparison')).toBeVisible();
  });

  test('runs 0/1 Knapsack optimizer and inspects correlation network', async ({ page }) => {
    await page.goto('http://localhost:3000/optimizer');
    await expect(page.getByText('0/1 Knapsack Portfolio Optimizer')).toBeVisible();
    await page.getByRole('button', { name: 'Optimize' }).click();
    await expect(page.getByText('Selected Portfolio Lots')).toBeVisible();

    await page.goto('http://localhost:3000/network');
    await expect(page.getByText('Pearson Daily Return Correlation Matrix')).toBeVisible();
  });
});
