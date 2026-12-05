import crypto from 'crypto';
import { Router } from 'express';
import { z } from 'zod';
import {
  addOrUpdatePortfolioHolding,
  createLocalUser,
  createUserPortfolio,
  findUserByEmail,
  getUserBacktestRuns,
  getUserOptimizationRuns,
  getUserPortfoliosWithHoldings,
  getUserSimulatedTrades,
  saveBacktestRun,
  saveOptimizationRun,
  updateUserProfile,
} from '../db/repository.ts';
import {
  hashPassword,
  optionalAuth,
  requireAuth,
  sanitizeUser,
  signJwtToken,
  verifyPassword,
  type AuthRequest,
} from './auth.ts';
import {
  runCppBacktest,
  runCppBinarySearch,
  runCppCompareStrategies,
  runCppCorrelationNetwork,
  runCppDpAnalysis,
  runCppPortfolioOptimize,
  runCppSegmentQuery,
  runCppSortStocks,
} from './cppBridge.ts';
import {
  getMarketSummaryMetrics,
  getSyntheticStock,
  getSyntheticStocks,
} from './marketData.ts';

export const apiRouter = Router();

// --- Health Check ---
apiRouter.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'AlgoTrade API',
    engine: 'C++20 STL',
    syntheticMarketData: true,
    timestamp: new Date().toISOString(),
  });
});

// --- Auth Endpoints ---
const registerSchema = z.object({
  email: z.string().email('Valid email address is required'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  fullName: z.string().min(2, 'Full name must be at least 2 characters').max(80),
});

apiRouter.post('/auth/register', async (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid registration payload' });
  }
  try {
    const existing = await findUserByEmail(parsed.data.email);
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }
    const user = await createLocalUser({
      uid: `local_${crypto.randomUUID()}`,
      email: parsed.data.email,
      fullName: parsed.data.fullName.trim(),
      passwordHash: hashPassword(parsed.data.password),
    });
    const token = signJwtToken(user);
    return res.status(201).json({ token, user: sanitizeUser(user) });
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Registration failed';
    return res.status(500).json({ error: msg });
  }
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

apiRouter.post('/auth/login', async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Valid email and password are required.' });
  }
  try {
    const user = await findUserByEmail(parsed.data.email);
    if (!user || !user.passwordHash || !verifyPassword(parsed.data.password, user.passwordHash)) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }
    const token = signJwtToken(user);
    return res.json({ token, user: sanitizeUser(user) });
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Login failed';
    return res.status(500).json({ error: msg });
  }
});

apiRouter.post('/auth/firebase-sync', requireAuth, async (req: AuthRequest, res) => {
  return res.json({ user: sanitizeUser(req.dbUser!) });
});

apiRouter.get('/auth/me', requireAuth, async (req: AuthRequest, res) => {
  return res.json({ user: sanitizeUser(req.dbUser!), provider: req.authProvider });
});

const profilePatchSchema = z.object({
  fullName: z.string().min(2).max(80).optional(),
  riskProfile: z.enum(['conservative', 'moderate', 'aggressive']).optional(),
  defaultCapital: z.number().min(1000).max(50000000).optional(),
  commissionBps: z.number().min(0).max(200).optional(),
});

apiRouter.patch('/auth/profile', requireAuth, async (req: AuthRequest, res) => {
  const parsed = profilePatchSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid profile settings' });
  }
  try {
    const updated = await updateUserProfile(req.dbUser!.id, parsed.data);
    return res.json({ user: sanitizeUser(updated) });
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Failed to update profile';
    return res.status(500).json({ error: msg });
  }
});

// --- Stock Explorer & Historical Data Endpoints ---
apiRouter.get('/stocks', async (req, res) => {
  try {
    const search = String(req.query.search || '').trim().toLowerCase();
    const sector = String(req.query.sector || 'all').trim();
    const sortBy = String(req.query.sortBy || 'performance_desc');
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));

    let stocks = getSyntheticStocks();

    if (sector && sector !== 'all') {
      stocks = stocks.filter((s) => s.sector.toLowerCase() === sector.toLowerCase());
    }
    if (search) {
      stocks = stocks.filter(
        (s) =>
          s.symbol.toLowerCase().includes(search) ||
          s.name.toLowerCase().includes(search) ||
          s.sector.toLowerCase().includes(search)
      );
    }

    // Use C++20 TradingEngine::sortStocksByPerformance when sorting by return
    if ((sortBy === 'performance_desc' || sortBy === 'performance_asc') && stocks.length > 0) {
      const cppSorted = await runCppSortStocks({
        descending: sortBy === 'performance_desc',
        stocks: stocks.map((s) => ({
          symbol: s.symbol,
          name: s.name,
          sector: s.sector,
          prices: s.prices,
        })),
      });
      const orderMap = new Map(cppSorted.ranked.map((r, idx) => [r.symbol, idx]));
      stocks = [...stocks].sort(
        (a, b) => (orderMap.get(a.symbol) ?? 0) - (orderMap.get(b.symbol) ?? 0)
      );
    } else if (sortBy === 'volatility_asc') {
      stocks = [...stocks].sort((a, b) => a.annualizedVolatilityPct - b.annualizedVolatilityPct);
    } else if (sortBy === 'marketcap_desc') {
      stocks = [...stocks].sort((a, b) => b.marketCapBillions - a.marketCapBillions);
    }

    const total = stocks.length;
    const paged = stocks.slice((page - 1) * limit, page * limit).map((s) => ({
      symbol: s.symbol,
      name: s.name,
      sector: s.sector,
      description: s.description,
      marketCapBillions: s.marketCapBillions,
      lotSize: s.lotSize,
      expectedAnnualReturnPct: s.expectedAnnualReturnPct,
      annualizedVolatilityPct: s.annualizedVolatilityPct,
      latestPrice: s.latestPrice,
      previousClose: s.previousClose,
      dailyChangePct: s.dailyChangePct,
      totalReturnPct: s.totalReturnPct,
      high52w: s.high52w,
      low52w: s.low52w,
      isSynthetic: s.isSynthetic,
      dataSource: s.dataSource,
      sparkline: s.prices.slice(-30).map((p) => ({ date: p.date, close: p.close })),
    }));

    return res.json({
      items: paged,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
      sectors: Array.from(new Set(getSyntheticStocks().map((s) => s.sector))),
      isSynthetic: true,
    });
  } catch (error) {
    console.error('GET /api/stocks failed:', error);
    return res.status(500).json({ error: 'Failed to retrieve stock catalog.' });
  }
});

apiRouter.get('/stocks/:symbol', async (req, res) => {
  const stock = getSyntheticStock(req.params.symbol);
  if (!stock) {
    return res.status(404).json({ error: `Synthetic stock '${req.params.symbol}' not found.` });
  }

  const startDate = String(req.query.startDate || '');
  const endDate = String(req.query.endDate || '');
  const filteredPrices = stock.prices.filter(
    (p) => (!startDate || p.date >= startDate) && (!endDate || p.date <= endDate)
  );

  // Compute 10-day and 30-day SMA overlays for chart convenience
  const enrichedPrices = filteredPrices.map((p, idx) => {
    const sma10 =
      idx >= 9
        ? Number(
            (
              filteredPrices.slice(idx - 9, idx + 1).reduce((a, b) => a + b.close, 0) / 10
            ).toFixed(2)
          )
        : null;
    const sma30 =
      idx >= 29
        ? Number(
            (
              filteredPrices.slice(idx - 29, idx + 1).reduce((a, b) => a + b.close, 0) / 30
            ).toFixed(2)
          )
        : null;
    return { ...p, sma10, sma30 };
  });

  return res.json({
    ...stock,
    prices: enrichedPrices,
    availableStartDate: stock.prices[0].date,
    availableEndDate: stock.prices[stock.prices.length - 1].date,
  });
});

// --- C++20 Segment Tree & Binary Search & Dynamic Programming Endpoints ---
const segmentQuerySchema = z.object({
  left: z.number().int().min(0),
  right: z.number().int().min(0),
  pointUpdate: z
    .object({
      index: z.number().int().min(0),
      value: z.number().positive(),
    })
    .optional(),
});

apiRouter.post('/stocks/:symbol/segment-query', async (req, res) => {
  const stock = getSyntheticStock(req.params.symbol);
  if (!stock) {
    return res.status(404).json({ error: `Stock '${req.params.symbol}' not found.` });
  }
  const parsed = segmentQuerySchema.safeParse(req.body);
  if (!parsed.success || parsed.data.left > parsed.data.right) {
    return res.status(400).json({ error: 'Valid range indices (left <= right) are required.' });
  }
  if (parsed.data.right >= stock.prices.length) {
    return res
      .status(400)
      .json({ error: `Right index must be < ${stock.prices.length}.` });
  }
  try {
    const result = await runCppSegmentQuery({
      prices: stock.prices,
      left: parsed.data.left,
      right: parsed.data.right,
      pointUpdate: parsed.data.pointUpdate,
    });
    return res.json({ symbol: stock.symbol, engine: 'C++20 SegmentTree', ...result });
  } catch (error) {
    return res.status(500).json({ error: (error as Error).message });
  }
});

apiRouter.get('/stocks/:symbol/binary-search', async (req, res) => {
  const stock = getSyntheticStock(req.params.symbol);
  if (!stock) {
    return res.status(404).json({ error: `Stock '${req.params.symbol}' not found.` });
  }
  const targetDate = String(req.query.date || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(targetDate)) {
    return res.status(400).json({ error: 'Query parameter `date` must match YYYY-MM-DD.' });
  }
  try {
    const result = await runCppBinarySearch({
      prices: stock.prices,
      targetDate,
    });
    return res.json({ symbol: stock.symbol, engine: 'C++20 BinarySearch', ...result });
  } catch (error) {
    return res.status(500).json({ error: (error as Error).message });
  }
});

apiRouter.get('/stocks/:symbol/dp-analysis', async (req, res) => {
  const stock = getSyntheticStock(req.params.symbol);
  if (!stock) {
    return res.status(404).json({ error: `Stock '${req.params.symbol}' not found.` });
  }
  const k = Math.min(20, Math.max(1, Number(req.query.k) || 3));
  const fee = Math.min(100, Math.max(0, Number(req.query.fee) || 2.0));
  const days = Math.min(stock.prices.length, Math.max(30, Number(req.query.days) || 252));
  const slice = stock.prices.slice(-days);

  try {
    const result = await runCppDpAnalysis({
      prices: slice,
      k,
      transactionFee: fee,
    });
    return res.json({
      symbol: stock.symbol,
      windowDays: slice.length,
      startDate: slice[0].date,
      endDate: slice[slice.length - 1].date,
      engine: 'C++20 DynamicProgrammingAnalyzer',
      ...result,
    });
  } catch (error) {
    return res.status(500).json({ error: (error as Error).message });
  }
});

// --- Dashboard Overview Endpoint ---
apiRouter.get('/dashboard/summary', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const marketOverview = getMarketSummaryMetrics();
    const allStocks = getSyntheticStocks();
    const topStocks = [...allStocks]
      .sort((a, b) => b.totalReturnPct - a.totalReturnPct)
      .slice(0, 6)
      .map((s) => ({
        symbol: s.symbol,
        name: s.name,
        sector: s.sector,
        latestPrice: s.latestPrice,
        dailyChangePct: s.dailyChangePct,
        totalReturnPct: s.totalReturnPct,
      }));

    if (!req.dbUser) {
      // Guest preview uses synthetic model portfolio metrics (clearly marked read-only)
      const modelAlloc = [
        { symbol: 'AURA', sector: 'Technology', value: 26400, weightPct: 24.0 },
        { symbol: 'QNTM', sector: 'Semiconductors', value: 28600, weightPct: 26.0 },
        { symbol: 'MRDN', sector: 'Financials', value: 19800, weightPct: 18.0 },
        { symbol: 'HLIX', sector: 'Healthcare', value: 17600, weightPct: 16.0 },
        { symbol: 'CASH', sector: 'Cash Reserve', value: 17600, weightPct: 16.0 },
      ];
      return res.json({
        authenticated: false,
        isSynthetic: true,
        portfolioValue: 110000,
        totalInvestment: 100000,
        totalProfitLoss: 10000,
        totalProfitLossPct: 10.0,
        dailyReturnPct: marketOverview.avgDailyReturnPct,
        cashBalance: 17600,
        portfolioGrowth: marketOverview.indexSeries.map((pt) => ({
          date: pt.date,
          portfolioValue: Number((pt.indexValue * 100).toFixed(2)),
          benchmarkValue: Number((pt.indexValue * 97.5).toFixed(2)),
        })),
        assetAllocation: modelAlloc,
        topStocks,
        recentTrades: [],
        marketOverview,
      });
    }

    const userPortfolios = await getUserPortfoliosWithHoldings(req.dbUser.id);
    const recentTrades = await getUserSimulatedTrades(req.dbUser.id, { limit: 10 });
    const recentBacktests = await getUserBacktestRuns(req.dbUser.id, 10);

    const totalInvestment = userPortfolios.reduce((acc, p) => acc + p.initialCash, 0);
    const portfolioValue = userPortfolios.reduce((acc, p) => acc + p.totalValue, 0);
    const cashBalance = userPortfolios.reduce((acc, p) => acc + p.cashBalance, 0);
    const totalProfitLoss = portfolioValue - totalInvestment;
    const totalProfitLossPct =
      totalInvestment > 0 ? (totalProfitLoss / totalInvestment) * 100 : 0;

    // Aggregate holdings across user portfolios
    const holdingMap = new Map<
      string,
      { symbol: string; sector: string; quantity: number; value: number; weightedDaily: number }
    >();
    for (const p of userPortfolios) {
      for (const h of p.holdings) {
        const prev = holdingMap.get(h.symbol);
        if (prev) {
          prev.quantity += h.quantity;
          prev.value += h.marketValue;
          prev.weightedDaily += h.marketValue * h.dailyChangePct;
        } else {
          holdingMap.set(h.symbol, {
            symbol: h.symbol,
            sector: h.sector,
            quantity: h.quantity,
            value: h.marketValue,
            weightedDaily: h.marketValue * h.dailyChangePct,
          });
        }
      }
    }

    const weightedDailySum = Array.from(holdingMap.values()).reduce(
      (acc, h) => acc + h.weightedDaily,
      0
    );
    const dailyReturnPct = portfolioValue > 0 ? weightedDailySum / portfolioValue : 0;

    const assetAllocation = Array.from(holdingMap.values())
      .map((h) => ({
        symbol: h.symbol,
        sector: h.sector,
        value: Number(h.value.toFixed(2)),
        weightPct: portfolioValue > 0 ? Number(((h.value / portfolioValue) * 100).toFixed(2)) : 0,
      }))
      .sort((a, b) => b.value - a.value);

    if (cashBalance > 0) {
      assetAllocation.push({
        symbol: 'CASH',
        sector: 'Cash Reserve',
        value: Number(cashBalance.toFixed(2)),
        weightPct:
          portfolioValue > 0 ? Number(((cashBalance / portfolioValue) * 100).toFixed(2)) : 0,
      });
    }

    // Build 90-day portfolio historical equity curve from current holdings + cash
    const sampleStock = allStocks[0];
    const totalDays = sampleStock.prices.length;
    const startIdx = Math.max(0, totalDays - 90);
    const portfolioGrowth = [];
    const baseIndex = marketOverview.indexSeries[0]?.indexValue || 1000;

    for (let i = startIdx; i < totalDays; i++) {
      let dayVal = cashBalance;
      for (const [sym, h] of holdingMap.entries()) {
        const stk = getSyntheticStock(sym);
        if (stk) {
          dayVal += h.quantity * stk.prices[i].close;
        }
      }
      const idxOffset = i - startIdx;
      const idxLevel = marketOverview.indexSeries[idxOffset]?.indexValue || baseIndex;
      const benchmarkVal = totalInvestment * (idxLevel / baseIndex);
      portfolioGrowth.push({
        date: sampleStock.prices[i].date,
        portfolioValue: Number(dayVal.toFixed(2)),
        benchmarkValue: Number(benchmarkVal.toFixed(2)),
      });
    }

    return res.json({
      authenticated: true,
      isSynthetic: true,
      portfolioValue: Number(portfolioValue.toFixed(2)),
      totalInvestment: Number(totalInvestment.toFixed(2)),
      totalProfitLoss: Number(totalProfitLoss.toFixed(2)),
      totalProfitLossPct: Number(totalProfitLossPct.toFixed(2)),
      dailyReturnPct: Number(dailyReturnPct.toFixed(2)),
      cashBalance: Number(cashBalance.toFixed(2)),
      portfoliosCount: userPortfolios.length,
      backtestsCount: recentBacktests.length,
      portfolioGrowth,
      assetAllocation,
      topStocks,
      recentTrades,
      portfolios: userPortfolios,
      marketOverview,
    });
  } catch (error) {
    console.error('GET /api/dashboard/summary failed:', error);
    return res.status(500).json({ error: 'Failed to assemble dashboard summary.' });
  }
});

// --- Portfolios & Holdings ---
apiRouter.get('/portfolios', requireAuth, async (req: AuthRequest, res) => {
  try {
    const items = await getUserPortfoliosWithHoldings(req.dbUser!.id);
    return res.json({ items });
  } catch (error) {
    return res.status(500).json({ error: (error as Error).message });
  }
});

const createPortfolioSchema = z.object({
  name: z.string().min(2).max(80),
  description: z.string().max(240).optional(),
  initialCash: z.number().min(1000).max(50000000),
});

apiRouter.post('/portfolios', requireAuth, async (req: AuthRequest, res) => {
  const parsed = createPortfolioSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid portfolio payload' });
  }
  try {
    const created = await createUserPortfolio(req.dbUser!.id, parsed.data);
    return res.status(201).json({ portfolio: created });
  } catch (error) {
    return res.status(500).json({ error: (error as Error).message });
  }
});

const orderSchema = z.object({
  symbol: z.string().min(1).max(10),
  side: z.enum(['BUY', 'SELL']),
  quantity: z.number().positive().max(1000000),
});

apiRouter.post('/portfolios/:id/orders', requireAuth, async (req: AuthRequest, res) => {
  const portfolioId = Number(req.params.id);
  if (!Number.isInteger(portfolioId) || portfolioId <= 0) {
    return res.status(400).json({ error: 'Invalid portfolio ID.' });
  }
  const parsed = orderSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid order payload' });
  }
  try {
    const portfolios = await addOrUpdatePortfolioHolding(
      req.dbUser!.id,
      portfolioId,
      parsed.data
    );
    return res.status(201).json({ portfolios });
  } catch (error) {
    const msg = (error as Error).message;
    const status = msg.includes('Insufficient') || msg.includes('not found') || msg.includes('Unknown') ? 400 : 500;
    return res.status(status).json({ error: msg });
  }
});

// --- Backtesting Endpoints (C++20 BacktestEngine + PostgreSQL persistence) ---
const backtestSchema = z.object({
  symbol: z.string().min(1).max(10),
  strategy: z.enum(['moving_average', 'mean_reversion', 'buy_and_hold']),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  initialInvestment: z.number().min(1000).max(50000000),
  commissionRate: z.number().min(0).max(0.05).optional(),
  slippageRate: z.number().min(0).max(0.05).optional(),
  params: z
    .object({
      shortWindow: z.number().int().min(2).max(100).optional(),
      longWindow: z.number().int().min(5).max(250).optional(),
      lookback: z.number().int().min(5).max(120).optional(),
      entryZ: z.number().min(-4).max(0).optional(),
      exitZ: z.number().min(-1).max(4).optional(),
    })
    .default({}),
});

apiRouter.post('/backtests/run', optionalAuth, async (req: AuthRequest, res) => {
  const parsed = backtestSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid backtest parameters' });
  }

  const stock = getSyntheticStock(parsed.data.symbol);
  if (!stock) {
    return res.status(404).json({ error: `Stock '${parsed.data.symbol}' not found.` });
  }

  const slicedPrices = stock.prices.filter(
    (p) =>
      (!parsed.data.startDate || p.date >= parsed.data.startDate) &&
      (!parsed.data.endDate || p.date <= parsed.data.endDate)
  );
  if (slicedPrices.length < 10) {
    return res
      .status(400)
      .json({ error: 'Selected date range must contain at least 10 trading days.' });
  }

  if (
    parsed.data.strategy === 'moving_average' &&
    (parsed.data.params.shortWindow ?? 10) >= (parsed.data.params.longWindow ?? 30)
  ) {
    return res
      .status(400)
      .json({ error: 'Short moving average window must be strictly smaller than long window.' });
  }

  try {
    const result = await runCppBacktest({
      symbol: stock.symbol,
      name: stock.name,
      sector: stock.sector,
      prices: slicedPrices,
      strategy: parsed.data.strategy,
      initialInvestment: parsed.data.initialInvestment,
      commissionRate: parsed.data.commissionRate ?? 0.001,
      slippageRate: parsed.data.slippageRate ?? 0.0005,
      params: parsed.data.params,
    });

    let savedRunId: number | null = null;
    if (req.dbUser) {
      const saved = await saveBacktestRun(req.dbUser.id, {
        symbol: stock.symbol,
        strategy: parsed.data.strategy,
        parametersJson: JSON.stringify(parsed.data.params),
        startDate: slicedPrices[0].date,
        endDate: slicedPrices[slicedPrices.length - 1].date,
        initialInvestment: parsed.data.initialInvestment,
        finalPortfolioValue: result.metrics.finalPortfolioValue,
        totalReturnPct: result.metrics.totalReturnPct,
        cagrPct: result.metrics.cagrPct,
        sharpeRatio: result.metrics.sharpeRatio,
        maxDrawdownPct: result.metrics.maxDrawdownPct,
        winRatePct: result.metrics.winRatePct,
        numberOfTrades: result.metrics.numberOfTrades,
        averageProfitPerTrade: result.metrics.averageProfitPerTrade,
        trades: result.trades,
      });
      savedRunId = saved.id;
    }

    return res.json({
      ...result,
      savedRunId,
      persisted: Boolean(savedRunId),
      isSynthetic: true,
      engine: 'C++20 BacktestEngine',
    });
  } catch (error) {
    return res.status(400).json({ error: (error as Error).message });
  }
});

const compareSchema = z.object({
  symbol: z.string().min(1).max(10),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  initialInvestment: z.number().min(1000).max(50000000),
  commissionRate: z.number().min(0).max(0.05).optional(),
  params: z
    .object({
      shortWindow: z.number().int().min(2).max(100).optional(),
      longWindow: z.number().int().min(5).max(250).optional(),
      lookback: z.number().int().min(5).max(120).optional(),
      entryZ: z.number().min(-4).max(0).optional(),
      exitZ: z.number().min(-1).max(4).optional(),
    })
    .default({}),
});

apiRouter.post('/backtests/compare', async (req, res) => {
  const parsed = compareSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid strategy comparison request.' });
  }
  const stock = getSyntheticStock(parsed.data.symbol);
  if (!stock) {
    return res.status(404).json({ error: `Stock '${parsed.data.symbol}' not found.` });
  }

  const slicedPrices = stock.prices.filter(
    (p) =>
      (!parsed.data.startDate || p.date >= parsed.data.startDate) &&
      (!parsed.data.endDate || p.date <= parsed.data.endDate)
  );
  if (slicedPrices.length < 15) {
    return res
      .status(400)
      .json({ error: 'Date range must include at least 15 trading days for strategy comparison.' });
  }

  try {
    const comparison = await runCppCompareStrategies({
      symbol: stock.symbol,
      prices: slicedPrices,
      initialInvestment: parsed.data.initialInvestment,
      commissionRate: parsed.data.commissionRate ?? 0.001,
      params: parsed.data.params,
    });
    return res.json({
      ...comparison,
      isSynthetic: true,
      engine: 'C++20 Polymorphic TradingStrategy Engine',
    });
  } catch (error) {
    return res.status(400).json({ error: (error as Error).message });
  }
});

apiRouter.get('/backtests', requireAuth, async (req: AuthRequest, res) => {
  const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
  const page = Math.max(1, Number(req.query.page) || 1);
  try {
    const items = await getUserBacktestRuns(req.dbUser!.id, limit, (page - 1) * limit);
    return res.json({ items, page, limit });
  } catch (error) {
    return res.status(500).json({ error: (error as Error).message });
  }
});

// --- Portfolio Optimizer (C++20 0/1 Knapsack DP) ---
const optimizerSchema = z.object({
  budget: z.number().min(1000).max(5000000),
  symbols: z.array(z.string()).min(2, 'Select at least 2 stocks to optimize'),
  customLotCosts: z.record(z.string(), z.number().positive()).optional(),
});

apiRouter.post('/optimizer/knapsack', optionalAuth, async (req: AuthRequest, res) => {
  const parsed = optimizerSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid optimizer inputs' });
  }

  const assets = [];
  for (const sym of parsed.data.symbols) {
    const stk = getSyntheticStock(sym);
    if (!stk) continue;
    const defaultCost = Number((stk.latestPrice * stk.lotSize).toFixed(2));
    const unitCost = parsed.data.customLotCosts?.[stk.symbol] ?? defaultCost;
    assets.push({
      symbol: stk.symbol,
      name: stk.name,
      unitCost,
      expectedReturnPct: stk.expectedAnnualReturnPct,
      volatility: stk.annualizedVolatilityPct,
    });
  }

  if (assets.length < 2) {
    return res.status(400).json({ error: 'At least 2 valid stock symbols are required.' });
  }

  try {
    const result = await runCppPortfolioOptimize({
      budget: parsed.data.budget,
      assets,
    });

    if (req.dbUser) {
      await saveOptimizationRun(req.dbUser.id, {
        budget: result.budget,
        totalAllocated: result.totalAllocated,
        remainingBudget: result.remainingBudget,
        expectedReturnPct: result.expectedReturnPct,
        equalWeightReturnPct: result.equalWeightReturnPct,
        selectedAssetsJson: JSON.stringify(result.selectedAssets),
      });
    }

    return res.json({
      ...result,
      candidateAssets: assets,
      assumptions: [
        'Discrete 0/1 lot allocation: each selected asset is purchased as one fixed capital lot (price × lot size) rather than fractional shares.',
        'Expected returns are annualized historical synthetic CAGRs; past synthetic returns do not guarantee future performance.',
        'Maximizes expected return under budget constraint without covariance/risk-aversion penalty (unlike Markowitz Mean-Variance Optimization).',
      ],
      engine: 'C++20 0/1 Knapsack Dynamic Programming',
      isSynthetic: true,
    });
  } catch (error) {
    return res.status(500).json({ error: (error as Error).message });
  }
});

apiRouter.get('/optimizer/history', requireAuth, async (req: AuthRequest, res) => {
  try {
    const items = await getUserOptimizationRuns(req.dbUser!.id, 15);
    return res.json({ items });
  } catch (error) {
    return res.status(500).json({ error: (error as Error).message });
  }
});

// --- Stock Correlation Network (C++20 Graph: BFS, DFS, Components, Dijkstra, Kruskal MST) ---
apiRouter.get('/network/correlation', async (req, res) => {
  const threshold = Math.min(0.95, Math.max(-0.5, Number(req.query.threshold) || 0.35));
  const startSymbol = String(req.query.start || 'AURA').toUpperCase();
  const targetSymbol = String(req.query.target || 'PTRX').toUpperCase();
  const windowDays = Math.min(504, Math.max(60, Number(req.query.days) || 252));

  const stocks = getSyntheticStocks();
  const series = stocks.map((s) => ({
    symbol: s.symbol,
    closes: s.prices.slice(-windowDays).map((p) => p.close),
  }));

  try {
    const network = await runCppCorrelationNetwork({
      threshold,
      startSymbol,
      targetSymbol,
      series,
    });

    const nodeDetails = stocks.map((s) => ({
      symbol: s.symbol,
      name: s.name,
      sector: s.sector,
      latestPrice: s.latestPrice,
      totalReturnPct: s.totalReturnPct,
      annualizedVolatilityPct: s.annualizedVolatilityPct,
    }));

    return res.json({
      ...network,
      nodeDetails,
      windowDays,
      isSynthetic: true,
      engine: 'C++20 StockGraph + DisjointSetUnion',
    });
  } catch (error) {
    return res.status(500).json({ error: (error as Error).message });
  }
});

// --- Trade History ---
apiRouter.get('/trades', requireAuth, async (req: AuthRequest, res) => {
  const symbol = req.query.symbol ? String(req.query.symbol) : undefined;
  const side = req.query.side ? String(req.query.side) : undefined;
  const strategy = req.query.strategy ? String(req.query.strategy) : undefined;
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 40));
  const page = Math.max(1, Number(req.query.page) || 1);

  try {
    const items = await getUserSimulatedTrades(req.dbUser!.id, {
      symbol,
      side,
      strategy,
      limit,
      offset: (page - 1) * limit,
    });
    return res.json({ items, page, limit });
  } catch (error) {
    return res.status(500).json({ error: (error as Error).message });
  }
});

// --- Performance Analytics ---
apiRouter.get('/analytics/performance', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const stocks = getSyntheticStocks();
    const backtests = req.dbUser ? await getUserBacktestRuns(req.dbUser.id, 30) : [];
    const trades = req.dbUser ? await getUserSimulatedTrades(req.dbUser.id, { limit: 100 }) : [];

    // Aggregate daily return distribution across top synthetic stocks
    const benchmark = stocks[0];
    const dailyReturnHistogram: Array<{ bucket: string; count: number }> = [
      { bucket: '<-3%', count: 0 },
      { bucket: '-3% to -1%', count: 0 },
      { bucket: '-1% to 0%', count: 0 },
      { bucket: '0% to +1%', count: 0 },
      { bucket: '+1% to +3%', count: 0 },
      { bucket: '>+3%', count: 0 },
    ];

    const drawdownSeries = [];
    let peak = benchmark.prices[0].close;
    for (let i = 1; i < benchmark.prices.length; i++) {
      const prev = benchmark.prices[i - 1].close;
      const curr = benchmark.prices[i].close;
      const retPct = ((curr - prev) / prev) * 100;
      if (retPct < -3) dailyReturnHistogram[0].count++;
      else if (retPct < -1) dailyReturnHistogram[1].count++;
      else if (retPct < 0) dailyReturnHistogram[2].count++;
      else if (retPct < 1) dailyReturnHistogram[3].count++;
      else if (retPct < 3) dailyReturnHistogram[4].count++;
      else dailyReturnHistogram[5].count++;

      if (curr > peak) peak = curr;
      const dd = Number((((peak - curr) / peak) * 100).toFixed(2));
      if (i % 3 === 0 || i === benchmark.prices.length - 1) {
        drawdownSeries.push({
          date: benchmark.prices[i].date,
          drawdownPct: -dd,
          dailyReturnPct: Number(retPct.toFixed(2)),
        });
      }
    }

    const sectorSummaryMap = new Map<
      string,
      { sector: string; count: number; avgReturnPct: number; avgVolPct: number }
    >();
    for (const s of stocks) {
      const cur = sectorSummaryMap.get(s.sector) ?? {
        sector: s.sector,
        count: 0,
        avgReturnPct: 0,
        avgVolPct: 0,
      };
      cur.count++;
      cur.avgReturnPct += s.totalReturnPct;
      cur.avgVolPct += s.annualizedVolatilityPct;
      sectorSummaryMap.set(s.sector, cur);
    }

    const sectorPerformance = Array.from(sectorSummaryMap.values()).map((x) => ({
      sector: x.sector,
      count: x.count,
      avgReturnPct: Number((x.avgReturnPct / x.count).toFixed(2)),
      avgVolPct: Number((x.avgVolPct / x.count).toFixed(2)),
    }));

    const closedSells = trades.filter((t) => t.side === 'SELL');
    const winningSells = closedSells.filter((t) => t.pnl > 0);
    const totalRealizedPnl = closedSells.reduce((acc, t) => acc + t.pnl, 0);

    return res.json({
      authenticated: Boolean(req.dbUser),
      isSynthetic: true,
      summary: {
        totalBacktestsRun: backtests.length,
        avgSharpeRatio:
          backtests.length > 0
            ? Number(
                (
                  backtests.reduce((a, b) => a + b.sharpeRatio, 0) / backtests.length
                ).toFixed(2)
              )
            : 1.42,
        avgMaxDrawdownPct:
          backtests.length > 0
            ? Number(
                (
                  backtests.reduce((a, b) => a + b.maxDrawdownPct, 0) / backtests.length
                ).toFixed(2)
              )
            : 11.8,
        closedTradesCount: closedSells.length,
        winRatePct:
          closedSells.length > 0
            ? Number(((winningSells.length / closedSells.length) * 100).toFixed(2))
            : 0,
        totalRealizedPnl: Number(totalRealizedPnl.toFixed(2)),
      },
      backtests,
      sectorPerformance,
      dailyReturnHistogram,
      drawdownSeries,
    });
  } catch (error) {
    console.error('GET /api/analytics/performance failed:', error);
    return res.status(500).json({ error: 'Failed to load performance analytics.' });
  }
});
