import { and, desc, eq } from 'drizzle-orm';
import { db } from './index.ts';
import {
  backtestRuns,
  optimizationRuns,
  portfolioHoldings,
  portfolios,
  simulatedTrades,
  users,
} from './schema.ts';
import { getSyntheticStock } from '../server/marketData.ts';

export type DbUser = typeof users.$inferSelect;

export async function findUserByEmail(email: string): Promise<DbUser | null> {
  try {
    const rows = await db
      .select()
      .from(users)
      .where(eq(users.email, email.toLowerCase()))
      .limit(1);
    return rows[0] ?? null;
  } catch (error) {
    console.error('Database query failed (findUserByEmail):', error);
    throw new Error('Unable to load user record right now.', { cause: error });
  }
}

export async function findUserByUid(uid: string): Promise<DbUser | null> {
  try {
    const rows = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
    return rows[0] ?? null;
  } catch (error) {
    console.error('Database query failed (findUserByUid):', error);
    throw new Error('Unable to load user record right now.', { cause: error });
  }
}

export async function findUserById(id: number): Promise<DbUser | null> {
  try {
    const rows = await db.select().from(users).where(eq(users.id, id)).limit(1);
    return rows[0] ?? null;
  } catch (error) {
    console.error('Database query failed (findUserById):', error);
    throw new Error('Unable to load user record right now.', { cause: error });
  }
}

export async function upsertFirebaseUser(
  uid: string,
  email: string,
  fullName: string
): Promise<DbUser> {
  try {
    const normalizedEmail = email.toLowerCase();
    const existingByEmail = await db
      .select()
      .from(users)
      .where(eq(users.email, normalizedEmail))
      .limit(1);

    let user: DbUser;
    if (existingByEmail[0] && existingByEmail[0].uid !== uid) {
      const updated = await db
        .update(users)
        .set({ uid, fullName: fullName || existingByEmail[0].fullName })
        .where(eq(users.id, existingByEmail[0].id))
        .returning();
      user = updated[0];
    } else {
      const result = await db
        .insert(users)
        .values({
          uid,
          email: normalizedEmail,
          fullName: fullName || normalizedEmail.split('@')[0],
        })
        .onConflictDoUpdate({
          target: users.uid,
          set: {
            email: normalizedEmail,
            fullName: fullName || normalizedEmail.split('@')[0],
          },
        })
        .returning();
      user = result[0];
    }

    await ensureStarterPortfolio(user.id);
    return user;
  } catch (error) {
    console.error('Database query failed (upsertFirebaseUser):', error);
    throw new Error('Failed to synchronize user account.', { cause: error });
  }
}

export async function createLocalUser(params: {
  uid: string;
  email: string;
  fullName: string;
  passwordHash: string;
}): Promise<DbUser> {
  try {
    const result = await db
      .insert(users)
      .values({
        uid: params.uid,
        email: params.email.toLowerCase(),
        fullName: params.fullName,
        passwordHash: params.passwordHash,
      })
      .returning();
    const user = result[0];
    await ensureStarterPortfolio(user.id);
    return user;
  } catch (error) {
    console.error('Database query failed (createLocalUser):', error);
    throw new Error('Failed to register account. Email may already be in use.', {
      cause: error,
    });
  }
}

export async function updateUserProfile(
  userId: number,
  updates: {
    fullName?: string;
    riskProfile?: string;
    defaultCapital?: number;
    commissionBps?: number;
  }
): Promise<DbUser> {
  try {
    const result = await db
      .update(users)
      .set(updates)
      .where(eq(users.id, userId))
      .returning();
    return result[0];
  } catch (error) {
    console.error('Database query failed (updateUserProfile):', error);
    throw new Error('Failed to update user settings.', { cause: error });
  }
}

/**
 * Seeds a realistic synthetic starter portfolio for new users so dashboards
 * immediately reflect real PostgreSQL holdings and simulated trades.
 */
export async function ensureStarterPortfolio(userId: number): Promise<void> {
  try {
    const existing = await db
      .select()
      .from(portfolios)
      .where(eq(portfolios.userId, userId))
      .limit(1);
    if (existing.length > 0) return;

    const starterHoldings = [
      { symbol: 'AURA', qty: 110, offsetDays: 95 },
      { symbol: 'QNTM', qty: 145, offsetDays: 82 },
      { symbol: 'MRDN', qty: 120, offsetDays: 68 },
      { symbol: 'HLIX', qty: 105, offsetDays: 50 },
    ];

    let spent = 0;
    const prepared = starterHoldings.map((item) => {
      const stk = getSyntheticStock(item.symbol);
      const barIdx = stk ? Math.max(0, stk.prices.length - item.offsetDays) : 0;
      const entryPrice = stk ? stk.prices[barIdx].close : 100;
      const entryDate = stk ? stk.prices[barIdx].date : '2026-08-01';
      spent += entryPrice * item.qty;
      return { ...item, entryPrice, entryDate };
    });

    const initialCash = 100000;
    const remainingCash = Math.max(5000, Number((initialCash - spent).toFixed(2)));

    const [createdPortfolio] = await db
      .insert(portfolios)
      .values({
        userId,
        name: 'Core Quant Multi-Sector',
        description: 'Synthetic multi-sector algorithmic research portfolio.',
        initialCash,
        cashBalance: remainingCash,
      })
      .returning();

    for (const h of prepared) {
      await db.insert(portfolioHoldings).values({
        portfolioId: createdPortfolio.id,
        symbol: h.symbol,
        quantity: h.qty,
        avgCost: h.entryPrice,
      });

      await db.insert(simulatedTrades).values({
        userId,
        portfolioId: createdPortfolio.id,
        symbol: h.symbol,
        side: 'BUY',
        tradeDate: h.entryDate,
        price: h.entryPrice,
        quantity: h.qty,
        fee: Number((h.entryPrice * h.qty * 0.001).toFixed(2)),
        pnl: 0,
        strategy: 'initial_allocation',
        reason: 'Starter synthetic portfolio position',
      });
    }
  } catch (error) {
    console.error('Database query failed (ensureStarterPortfolio):', error);
  }
}

export async function getUserPortfoliosWithHoldings(userId: number) {
  try {
    const userPortfolios = await db
      .select()
      .from(portfolios)
      .where(eq(portfolios.userId, userId))
      .orderBy(desc(portfolios.createdAt));

    const results = [];
    for (const p of userPortfolios) {
      const holdings = await db
        .select()
        .from(portfolioHoldings)
        .where(eq(portfolioHoldings.portfolioId, p.id));

      const enrichedHoldings = holdings.map((h) => {
        const stock = getSyntheticStock(h.symbol);
        const currentPrice = stock ? stock.latestPrice : h.avgCost;
        const marketValue = currentPrice * h.quantity;
        const costBasis = h.avgCost * h.quantity;
        const unrealizedPnl = marketValue - costBasis;
        const unrealizedPnlPct = costBasis > 0 ? (unrealizedPnl / costBasis) * 100 : 0;
        return {
          ...h,
          name: stock?.name ?? h.symbol,
          sector: stock?.sector ?? 'Equity',
          currentPrice,
          dailyChangePct: stock?.dailyChangePct ?? 0,
          marketValue: Number(marketValue.toFixed(2)),
          costBasis: Number(costBasis.toFixed(2)),
          unrealizedPnl: Number(unrealizedPnl.toFixed(2)),
          unrealizedPnlPct: Number(unrealizedPnlPct.toFixed(2)),
        };
      });

      const holdingsValue = enrichedHoldings.reduce((acc, h) => acc + h.marketValue, 0);
      const totalValue = holdingsValue + p.cashBalance;
      const totalPnl = totalValue - p.initialCash;

      results.push({
        ...p,
        holdings: enrichedHoldings,
        holdingsValue: Number(holdingsValue.toFixed(2)),
        totalValue: Number(totalValue.toFixed(2)),
        totalPnl: Number(totalPnl.toFixed(2)),
        totalPnlPct: p.initialCash > 0 ? Number(((totalPnl / p.initialCash) * 100).toFixed(2)) : 0,
      });
    }
    return results;
  } catch (error) {
    console.error('Database query failed (getUserPortfoliosWithHoldings):', error);
    throw new Error('Failed to load portfolios.', { cause: error });
  }
}

export async function createUserPortfolio(
  userId: number,
  data: { name: string; description?: string; initialCash: number }
) {
  try {
    const [created] = await db
      .insert(portfolios)
      .values({
        userId,
        name: data.name,
        description: data.description ?? '',
        initialCash: data.initialCash,
        cashBalance: data.initialCash,
      })
      .returning();
    return created;
  } catch (error) {
    console.error('Database query failed (createUserPortfolio):', error);
    throw new Error('Failed to create portfolio.', { cause: error });
  }
}

export async function addOrUpdatePortfolioHolding(
  userId: number,
  portfolioId: number,
  input: { symbol: string; side: 'BUY' | 'SELL'; quantity: number }
) {
  try {
    const [portfolio] = await db
      .select()
      .from(portfolios)
      .where(and(eq(portfolios.id, portfolioId), eq(portfolios.userId, userId)))
      .limit(1);

    if (!portfolio) {
      throw new Error('Portfolio not found or access denied.');
    }

    const stock = getSyntheticStock(input.symbol);
    if (!stock) {
      throw new Error(`Unknown synthetic stock symbol: ${input.symbol}`);
    }

    const price = stock.latestPrice;
    const tradeDate = stock.prices[stock.prices.length - 1].date;
    const notional = price * input.quantity;
    const fee = Number((notional * 0.001).toFixed(2));

    const existingRows = await db
      .select()
      .from(portfolioHoldings)
      .where(
        and(
          eq(portfolioHoldings.portfolioId, portfolioId),
          eq(portfolioHoldings.symbol, stock.symbol)
        )
      )
      .limit(1);

    const existing = existingRows[0];

    if (input.side === 'BUY') {
      const totalCost = notional + fee;
      if (portfolio.cashBalance < totalCost) {
        throw new Error(
          `Insufficient cash balance ($${portfolio.cashBalance.toFixed(2)}) for purchase ($${totalCost.toFixed(2)}).`
        );
      }

      if (existing) {
        const newQty = existing.quantity + input.quantity;
        const newAvgCost =
          (existing.quantity * existing.avgCost + totalCost) / newQty;
        await db
          .update(portfolioHoldings)
          .set({
            quantity: Number(newQty.toFixed(4)),
            avgCost: Number(newAvgCost.toFixed(4)),
            updatedAt: new Date(),
          })
          .where(eq(portfolioHoldings.id, existing.id));
      } else {
        await db.insert(portfolioHoldings).values({
          portfolioId,
          symbol: stock.symbol,
          quantity: input.quantity,
          avgCost: Number((totalCost / input.quantity).toFixed(4)),
        });
      }

      await db
        .update(portfolios)
        .set({ cashBalance: Number((portfolio.cashBalance - totalCost).toFixed(2)) })
        .where(eq(portfolios.id, portfolioId));

      await db.insert(simulatedTrades).values({
        userId,
        portfolioId,
        symbol: stock.symbol,
        side: 'BUY',
        tradeDate,
        price,
        quantity: input.quantity,
        fee,
        pnl: 0,
        strategy: 'manual_portfolio',
        reason: `Simulated manual buy in ${portfolio.name}`,
      });
    } else {
      if (!existing || existing.quantity < input.quantity) {
        throw new Error(`Insufficient shares of ${stock.symbol} to sell.`);
      }

      const netProceeds = notional - fee;
      const realizedPnl = netProceeds - existing.avgCost * input.quantity;
      const remainingQty = Number((existing.quantity - input.quantity).toFixed(4));

      if (remainingQty <= 0.0001) {
        await db.delete(portfolioHoldings).where(eq(portfolioHoldings.id, existing.id));
      } else {
        await db
          .update(portfolioHoldings)
          .set({ quantity: remainingQty, updatedAt: new Date() })
          .where(eq(portfolioHoldings.id, existing.id));
      }

      await db
        .update(portfolios)
        .set({ cashBalance: Number((portfolio.cashBalance + netProceeds).toFixed(2)) })
        .where(eq(portfolios.id, portfolioId));

      await db.insert(simulatedTrades).values({
        userId,
        portfolioId,
        symbol: stock.symbol,
        side: 'SELL',
        tradeDate,
        price,
        quantity: input.quantity,
        fee,
        pnl: Number(realizedPnl.toFixed(2)),
        strategy: 'manual_portfolio',
        reason: `Simulated manual sell in ${portfolio.name}`,
      });
    }

    return await getUserPortfoliosWithHoldings(userId);
  } catch (error) {
    console.error('Database query failed (addOrUpdatePortfolioHolding):', error);
    if (error instanceof Error && (error.message.includes('Insufficient') || error.message.includes('not found') || error.message.includes('Unknown'))) {
      throw error;
    }
    throw new Error('Failed to execute simulated portfolio order.', { cause: error });
  }
}

export async function saveBacktestRun(
  userId: number,
  payload: {
    symbol: string;
    strategy: string;
    parametersJson: string;
    startDate: string;
    endDate: string;
    initialInvestment: number;
    finalPortfolioValue: number;
    totalReturnPct: number;
    cagrPct: number;
    sharpeRatio: number;
    maxDrawdownPct: number;
    winRatePct: number;
    numberOfTrades: number;
    averageProfitPerTrade: number;
    trades: Array<{
      symbol: string;
      side: string;
      date: string;
      price: number;
      quantity: number;
      fee: number;
      pnl: number;
      reason: string;
    }>;
  }
) {
  try {
    const [run] = await db
      .insert(backtestRuns)
      .values({
        userId,
        symbol: payload.symbol,
        strategy: payload.strategy,
        parametersJson: payload.parametersJson,
        startDate: payload.startDate,
        endDate: payload.endDate,
        initialInvestment: payload.initialInvestment,
        finalPortfolioValue: payload.finalPortfolioValue,
        totalReturnPct: payload.totalReturnPct,
        cagrPct: payload.cagrPct,
        sharpeRatio: payload.sharpeRatio,
        maxDrawdownPct: payload.maxDrawdownPct,
        winRatePct: payload.winRatePct,
        numberOfTrades: payload.numberOfTrades,
        averageProfitPerTrade: payload.averageProfitPerTrade,
      })
      .returning();

    if (payload.trades.length > 0) {
      const capped = payload.trades.slice(0, 60);
      await db.insert(simulatedTrades).values(
        capped.map((t) => ({
          userId,
          backtestRunId: run.id,
          symbol: t.symbol,
          side: t.side,
          tradeDate: t.date,
          price: Number(t.price.toFixed(4)),
          quantity: Number(t.quantity.toFixed(4)),
          fee: Number(t.fee.toFixed(2)),
          pnl: Number(t.pnl.toFixed(2)),
          strategy: payload.strategy,
          reason: t.reason,
        }))
      );
    }

    return run;
  } catch (error) {
    console.error('Database query failed (saveBacktestRun):', error);
    throw new Error('Failed to store backtest run.', { cause: error });
  }
}

export async function getUserBacktestRuns(userId: number, limit = 25, offset = 0) {
  try {
    return await db
      .select()
      .from(backtestRuns)
      .where(eq(backtestRuns.userId, userId))
      .orderBy(desc(backtestRuns.createdAt))
      .limit(limit)
      .offset(offset);
  } catch (error) {
    console.error('Database query failed (getUserBacktestRuns):', error);
    throw new Error('Failed to load backtest history.', { cause: error });
  }
}

export async function getUserSimulatedTrades(
  userId: number,
  options: { symbol?: string; side?: string; strategy?: string; limit?: number; offset?: number } = {}
) {
  try {
    const conditions = [eq(simulatedTrades.userId, userId)];
    if (options.symbol) {
      conditions.push(eq(simulatedTrades.symbol, options.symbol.toUpperCase()));
    }
    if (options.side && (options.side === 'BUY' || options.side === 'SELL')) {
      conditions.push(eq(simulatedTrades.side, options.side));
    }
    if (options.strategy) {
      conditions.push(eq(simulatedTrades.strategy, options.strategy));
    }

    return await db
      .select()
      .from(simulatedTrades)
      .where(and(...conditions))
      .orderBy(desc(simulatedTrades.createdAt))
      .limit(options.limit ?? 50)
      .offset(options.offset ?? 0);
  } catch (error) {
    console.error('Database query failed (getUserSimulatedTrades):', error);
    throw new Error('Failed to load trade history.', { cause: error });
  }
}

export async function saveOptimizationRun(
  userId: number,
  payload: {
    budget: number;
    totalAllocated: number;
    remainingBudget: number;
    expectedReturnPct: number;
    equalWeightReturnPct: number;
    selectedAssetsJson: string;
  }
) {
  try {
    const [row] = await db
      .insert(optimizationRuns)
      .values({ userId, ...payload })
      .returning();
    return row;
  } catch (error) {
    console.error('Database query failed (saveOptimizationRun):', error);
    throw new Error('Failed to save portfolio optimization run.', { cause: error });
  }
}

export async function getUserOptimizationRuns(userId: number, limit = 15) {
  try {
    return await db
      .select()
      .from(optimizationRuns)
      .where(eq(optimizationRuns.userId, userId))
      .orderBy(desc(optimizationRuns.createdAt))
      .limit(limit);
  } catch (error) {
    console.error('Database query failed (getUserOptimizationRuns):', error);
    throw new Error('Failed to load optimization history.', { cause: error });
  }
}
