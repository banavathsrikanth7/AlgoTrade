import { execFile } from 'child_process';
import fs from 'fs';
import path from 'path';
import type { PricePoint } from './marketData.ts';

const ENGINE_BINARY_PATH = path.resolve(process.cwd(), 'engine', 'build', 'algotrade_engine');

function invokeCppEngine<T>(payload: Record<string, unknown>): Promise<T> {
  return new Promise((resolve, reject) => {
    if (!fs.existsSync(ENGINE_BINARY_PATH)) {
      reject(
        new Error(
          'C++20 algorithm engine binary not found. Run `make -C engine all` to build it.'
        )
      );
      return;
    }

    const child = execFile(
      ENGINE_BINARY_PATH,
      [],
      {
        maxBuffer: 25 * 1024 * 1024,
        timeout: 15000,
      },
      (error, stdout, stderr) => {
        if (error) {
          let errMsg = stderr?.trim() || error.message;
          try {
            const parsedErr = JSON.parse(errMsg);
            if (parsedErr.error) errMsg = parsedErr.error;
          } catch {
            // keep raw message
          }
          reject(new Error(`C++20 Engine Error: ${errMsg}`));
          return;
        }
        try {
          const parsed = JSON.parse(stdout) as T;
          resolve(parsed);
        } catch (parseErr) {
          reject(new Error(`Failed to parse C++20 engine output: ${(parseErr as Error).message}`));
        }
      }
    );

    if (child.stdin) {
      child.stdin.write(JSON.stringify(payload));
      child.stdin.end();
    }
  });
}

export interface CppBacktestMetrics {
  initialCapital: number;
  finalPortfolioValue: number;
  totalReturnPct: number;
  cagrPct: number;
  sharpeRatio: number;
  maxDrawdownPct: number;
  winRatePct: number;
  numberOfTrades: number;
  closedRoundTrips: number;
  averageProfitPerTrade: number;
  totalFeesPaid: number;
}

export interface CppTrade {
  symbol: string;
  side: 'BUY' | 'SELL';
  date: string;
  price: number;
  quantity: number;
  fee: number;
  pnl: number;
  reason: string;
}

export interface CppEquityPoint {
  date: string;
  price: number;
  equity: number;
  dailyReturnPct: number;
  drawdownPct: number;
  shortSma: number | null;
  longSma: number | null;
}

export interface CppBacktestResult {
  symbol: string;
  strategyId: string;
  strategyName: string;
  parametersDescription: string;
  metrics: CppBacktestMetrics;
  trades: CppTrade[];
  equityCurve: CppEquityPoint[];
}

export async function runCppBacktest(input: {
  symbol: string;
  name: string;
  sector: string;
  prices: PricePoint[];
  strategy: 'moving_average' | 'mean_reversion' | 'buy_and_hold';
  initialInvestment: number;
  commissionRate?: number;
  slippageRate?: number;
  params: {
    shortWindow?: number;
    longWindow?: number;
    lookback?: number;
    entryZ?: number;
    exitZ?: number;
  };
}): Promise<CppBacktestResult> {
  return invokeCppEngine<CppBacktestResult>({
    command: 'backtest',
    ...input,
  });
}

export async function runCppCompareStrategies(input: {
  symbol: string;
  prices: PricePoint[];
  initialInvestment: number;
  commissionRate?: number;
  slippageRate?: number;
  params: {
    shortWindow?: number;
    longWindow?: number;
    lookback?: number;
    entryZ?: number;
    exitZ?: number;
  };
}): Promise<{ symbol: string; results: CppBacktestResult[] }> {
  return invokeCppEngine<{ symbol: string; results: CppBacktestResult[] }>({
    command: 'compare_strategies',
    ...input,
  });
}

export async function runCppSegmentQuery(input: {
  prices: PricePoint[];
  left: number;
  right: number;
  pointUpdate?: { index: number; value: number };
}) {
  return invokeCppEngine<{
    leftIndex: number;
    rightIndex: number;
    startDate: string;
    endDate: string;
    count: number;
    rangeSum: number;
    rangeAverage: number;
    rangeMin: number;
    rangeMax: number;
    prefixSumBaseline: number;
    pointUpdateApplied: boolean;
  }>({
    command: 'segment_query',
    ...input,
  });
}

export async function runCppBinarySearch(input: {
  prices: PricePoint[];
  targetDate: string;
}) {
  return invokeCppEngine<{
    targetDate: string;
    exactMatch: boolean;
    index: number;
    point: PricePoint | null;
  }>({
    command: 'binary_search_price',
    ...input,
  });
}

export async function runCppDpAnalysis(input: {
  prices: PricePoint[];
  k: number;
  transactionFee: number;
}) {
  return invokeCppEngine<{
    oneTransaction: {
      maxProfit: number;
      transactions: Array<{
        buyIndex: number;
        sellIndex: number;
        buyDate: string;
        sellDate: string;
        buyPrice: number;
        sellPrice: number;
        profit: number;
      }>;
    };
    unlimitedTransactions: {
      maxProfit: number;
      transactions: Array<{
        buyIndex: number;
        sellIndex: number;
        buyDate: string;
        sellDate: string;
        buyPrice: number;
        sellPrice: number;
        profit: number;
      }>;
    };
    atMostKTransactions: {
      maxProfit: number;
      transactions: Array<{
        buyIndex: number;
        sellIndex: number;
        buyDate: string;
        sellDate: string;
        buyPrice: number;
        sellPrice: number;
        profit: number;
      }>;
    };
    k: number;
    withTransactionFee: { fee: number; maxProfit: number };
    withCooldown: { maxProfit: number };
    longestIncreasingSubsequence: {
      length: number;
      sequence: Array<{ index: number; date: string; price: number }>;
    };
  }>({
    command: 'dp_analysis',
    ...input,
  });
}

export async function runCppPortfolioOptimize(input: {
  budget: number;
  assets: Array<{
    symbol: string;
    name: string;
    unitCost: number;
    expectedReturnPct: number;
    volatility: number;
  }>;
}) {
  return invokeCppEngine<{
    budget: number;
    totalAllocated: number;
    remainingBudget: number;
    totalExpectedProfit: number;
    expectedReturnPct: number;
    equalWeightAllocated: number;
    equalWeightExpectedProfit: number;
    equalWeightReturnPct: number;
    outperformancePct: number;
    budgetGranularity: number;
    selectedAssets: Array<{
      symbol: string;
      name: string;
      cost: number;
      expectedReturnPct: number;
      expectedProfit: number;
      weightPct: number;
    }>;
  }>({
    command: 'portfolio_optimize',
    ...input,
  });
}

export async function runCppCorrelationNetwork(input: {
  threshold: number;
  startSymbol?: string;
  targetSymbol?: string;
  series: Array<{ symbol: string; closes: number[] }>;
}) {
  return invokeCppEngine<{
    threshold: number;
    distanceFormula: string;
    nodes: string[];
    edges: Array<{
      source: string;
      target: string;
      correlation: number;
      distance: number;
    }>;
    correlationMatrix: number[][];
    bfs: { start: string; order: string[] };
    dfs: { start: string; order: string[] };
    connectedComponents: string[][];
    shortestPath: {
      source: string;
      target: string;
      reachable: boolean;
      totalDistance: number;
      path: string[];
    };
    mst: {
      totalDistance: number;
      edges: Array<{
        source: string;
        target: string;
        correlation: number;
        distance: number;
      }>;
    };
  }>({
    command: 'correlation_network',
    ...input,
  });
}

export async function runCppSortStocks(input: {
  descending: boolean;
  stocks: Array<{
    symbol: string;
    name: string;
    sector: string;
    prices: PricePoint[];
  }>;
}) {
  return invokeCppEngine<{
    ranked: Array<{
      symbol: string;
      totalReturnPct: number;
      latestPrice: number;
      annualizedVolatility: number;
    }>;
  }>({
    command: 'sort_stocks',
    ...input,
  });
}
