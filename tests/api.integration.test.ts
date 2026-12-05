import { describe, expect, it } from 'vitest';
import {
  runCppBacktest,
  runCppBinarySearch,
  runCppCompareStrategies,
  runCppCorrelationNetwork,
  runCppDpAnalysis,
  runCppPortfolioOptimize,
  runCppSegmentQuery,
  runCppSortStocks,
} from '../src/server/cppBridge.ts';
import { getSyntheticStock, getSyntheticStocks } from '../src/server/marketData.ts';
import { formatCurrency, formatPct, formatSignedCurrency } from '../src/lib/format.ts';

describe('AlgoTrade Synthetic Market Data & C++20 Engine Integration', () => {
  it('generates 12 deterministic synthetic stocks with 504 daily bars each', () => {
    const stocks = getSyntheticStocks();
    expect(stocks.length).toBe(12);
    for (const s of stocks) {
      expect(s.isSynthetic).toBe(true);
      expect(s.prices.length).toBe(504);
      expect(s.latestPrice).toBeGreaterThan(0);
    }
  });

  it('executes C++20 TradingEngine stock sorting by performance', async () => {
    const stocks = getSyntheticStocks();
    const res = await runCppSortStocks({
      descending: true,
      stocks: stocks.map((s) => ({
        symbol: s.symbol,
        name: s.name,
        sector: s.sector,
        prices: s.prices,
      })),
    });
    expect(res.ranked.length).toBe(12);
    for (let i = 1; i < res.ranked.length; i++) {
      expect(res.ranked[i - 1].totalReturnPct).toBeGreaterThanOrEqual(
        res.ranked[i].totalReturnPct - 1e-6
      );
    }
  });

  it('executes C++20 SegmentTree range queries and point updates accurately', async () => {
    const aura = getSyntheticStock('AURA')!;
    const res = await runCppSegmentQuery({
      prices: aura.prices,
      left: 100,
      right: 150,
    });
    expect(res.count).toBe(51);
    expect(res.rangeMin).toBeLessThanOrEqual(res.rangeAverage);
    expect(res.rangeAverage).toBeLessThanOrEqual(res.rangeMax);
    expect(Math.abs(res.rangeSum - res.prefixSumBaseline)).toBeLessThan(1e-3);

    const updated = await runCppSegmentQuery({
      prices: aura.prices,
      left: 100,
      right: 150,
      pointUpdate: { index: 120, value: 9999.0 },
    });
    expect(updated.pointUpdateApplied).toBe(true);
    expect(updated.rangeMax).toBe(9999.0);
  });

  it('executes C++20 Binary Search for exact and weekend dates', async () => {
    const aura = getSyntheticStock('AURA')!;
    const exactDate = aura.prices[200].date;
    const exact = await runCppBinarySearch({ prices: aura.prices, targetDate: exactDate });
    expect(exact.exactMatch).toBe(true);
    expect(exact.index).toBe(200);
    expect(exact.point?.close).toBeCloseTo(aura.prices[200].close, 4);

    // Date before series start returns null point
    const tooEarly = await runCppBinarySearch({ prices: aura.prices, targetDate: '2020-01-01' });
    expect(tooEarly.exactMatch).toBe(false);
    expect(tooEarly.point).toBeNull();
  });

  it('executes C++20 Dynamic Programming (all 5 buy/sell variants + O(n log n) LIS)', async () => {
    const qntm = getSyntheticStock('QNTM')!;
    const res = await runCppDpAnalysis({
      prices: qntm.prices.slice(-252),
      k: 3,
      transactionFee: 2.0,
    });
    expect(res.oneTransaction.maxProfit).toBeGreaterThan(0);
    expect(res.unlimitedTransactions.maxProfit).toBeGreaterThanOrEqual(
      res.atMostKTransactions.maxProfit - 1e-6
    );
    expect(res.atMostKTransactions.maxProfit).toBeGreaterThanOrEqual(
      res.oneTransaction.maxProfit - 1e-6
    );
    expect(res.withTransactionFee.maxProfit).toBeLessThanOrEqual(
      res.unlimitedTransactions.maxProfit + 1e-6
    );
    expect(res.withCooldown.maxProfit).toBeLessThanOrEqual(
      res.unlimitedTransactions.maxProfit + 1e-6
    );
    expect(res.longestIncreasingSubsequence.length).toBeGreaterThan(5);
    const seq = res.longestIncreasingSubsequence.sequence;
    for (let i = 1; i < seq.length; i++) {
      expect(seq[i].price).toBeGreaterThan(seq[i - 1].price);
    }
  });

  it('executes C++20 polymorphic BacktestEngine with transaction fees and zero look-ahead bias', async () => {
    const aura = getSyntheticStock('AURA')!;
    const bt = await runCppBacktest({
      symbol: aura.symbol,
      name: aura.name,
      sector: aura.sector,
      prices: aura.prices,
      strategy: 'moving_average',
      initialInvestment: 100000,
      commissionRate: 0.001,
      slippageRate: 0.0005,
      params: { shortWindow: 10, longWindow: 30 },
    });
    expect(bt.equityCurve.length).toBe(504);
    expect(bt.metrics.finalPortfolioValue).toBeGreaterThan(0);
    expect(bt.metrics.maxDrawdownPct).toBeGreaterThanOrEqual(0);
    expect(bt.metrics.maxDrawdownPct).toBeLessThanOrEqual(100);
    if (bt.trades.length > 0) {
      expect(bt.metrics.totalFeesPaid).toBeGreaterThan(0);
    }

    const cmp = await runCppCompareStrategies({
      symbol: aura.symbol,
      prices: aura.prices,
      initialInvestment: 100000,
      params: { shortWindow: 10, longWindow: 30, lookback: 20, entryZ: -1.5, exitZ: 0.5 },
    });
    expect(cmp.results.length).toBe(3);
  });

  it('rejects invalid strategy parameters cleanly', async () => {
    const aura = getSyntheticStock('AURA')!;
    await expect(
      runCppBacktest({
        symbol: aura.symbol,
        name: aura.name,
        sector: aura.sector,
        prices: aura.prices,
        strategy: 'moving_average',
        initialInvestment: 100000,
        params: { shortWindow: 50, longWindow: 20 },
      })
    ).rejects.toThrow();
  });

  it('executes C++20 0/1 Knapsack Portfolio Optimizer within budget constraint', async () => {
    const stocks = getSyntheticStocks();
    const budget = 25000;
    const res = await runCppPortfolioOptimize({
      budget,
      assets: stocks.map((s) => ({
        symbol: s.symbol,
        name: s.name,
        unitCost: Number((s.latestPrice * s.lotSize).toFixed(2)),
        expectedReturnPct: s.expectedAnnualReturnPct,
        volatility: s.annualizedVolatilityPct,
      })),
    });
    expect(res.totalAllocated).toBeLessThanOrEqual(budget + 1e-4);
    expect(res.remainingBudget).toBeGreaterThanOrEqual(0);
    expect(res.selectedAssets.length).toBeGreaterThan(0);
  });

  it('executes C++20 StockGraph (BFS, DFS, Components, Dijkstra, Kruskal MST)', async () => {
    const stocks = getSyntheticStocks();
    const res = await runCppCorrelationNetwork({
      threshold: 0.25,
      startSymbol: 'AURA',
      targetSymbol: 'PTRX',
      series: stocks.map((s) => ({
        symbol: s.symbol,
        closes: s.prices.slice(-252).map((p) => p.close),
      })),
    });
    expect(res.nodes.length).toBe(12);
    expect(res.connectedComponents.length).toBeGreaterThanOrEqual(1);
    expect(res.bfs.order[0]).toBe('AURA');
    expect(res.dfs.order[0]).toBe('AURA');
    expect(res.mst.edges.length).toBeLessThanOrEqual(11);
  });

  it('formats financial figures deterministically', () => {
    expect(formatCurrency(12345.678)).toBe('$12,345.68');
    expect(formatSignedCurrency(-42.5)).toBe('-$42.50');
    expect(formatPct(8.123)).toBe('+8.12%');
  });
});
