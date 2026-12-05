import { relations } from 'drizzle-orm';
import {
  doublePrecision,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull().unique(),
  fullName: text('full_name').notNull(),
  passwordHash: text('password_hash'),
  role: text('role').notNull().default('analyst'),
  riskProfile: text('risk_profile').notNull().default('moderate'),
  defaultCapital: doublePrecision('default_capital').notNull().default(100000),
  commissionBps: doublePrecision('commission_bps').notNull().default(10),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const portfolios = pgTable('portfolios', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  description: text('description').notNull().default(''),
  initialCash: doublePrecision('initial_cash').notNull().default(100000),
  cashBalance: doublePrecision('cash_balance').notNull().default(100000),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const portfolioHoldings = pgTable('portfolio_holdings', {
  id: serial('id').primaryKey(),
  portfolioId: integer('portfolio_id')
    .references(() => portfolios.id, { onDelete: 'cascade' })
    .notNull(),
  symbol: text('symbol').notNull(),
  quantity: doublePrecision('quantity').notNull(),
  avgCost: doublePrecision('avg_cost').notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const backtestRuns = pgTable('backtest_runs', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  symbol: text('symbol').notNull(),
  strategy: text('strategy').notNull(),
  parametersJson: text('parameters_json').notNull(),
  startDate: text('start_date').notNull(),
  endDate: text('end_date').notNull(),
  initialInvestment: doublePrecision('initial_investment').notNull(),
  finalPortfolioValue: doublePrecision('final_portfolio_value').notNull(),
  totalReturnPct: doublePrecision('total_return_pct').notNull(),
  cagrPct: doublePrecision('cagr_pct').notNull(),
  sharpeRatio: doublePrecision('sharpe_ratio').notNull(),
  maxDrawdownPct: doublePrecision('max_drawdown_pct').notNull(),
  winRatePct: doublePrecision('win_rate_pct').notNull(),
  numberOfTrades: integer('number_of_trades').notNull(),
  averageProfitPerTrade: doublePrecision('average_profit_per_trade').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const simulatedTrades = pgTable('simulated_trades', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  portfolioId: integer('portfolio_id').references(() => portfolios.id, {
    onDelete: 'set null',
  }),
  backtestRunId: integer('backtest_run_id').references(() => backtestRuns.id, {
    onDelete: 'set null',
  }),
  symbol: text('symbol').notNull(),
  side: text('side').notNull(),
  tradeDate: text('trade_date').notNull(),
  price: doublePrecision('price').notNull(),
  quantity: doublePrecision('quantity').notNull(),
  fee: doublePrecision('fee').notNull().default(0),
  pnl: doublePrecision('pnl').notNull().default(0),
  strategy: text('strategy').notNull().default('manual'),
  reason: text('reason').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const optimizationRuns = pgTable('optimization_runs', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  budget: doublePrecision('budget').notNull(),
  totalAllocated: doublePrecision('total_allocated').notNull(),
  remainingBudget: doublePrecision('remaining_budget').notNull(),
  expectedReturnPct: doublePrecision('expected_return_pct').notNull(),
  equalWeightReturnPct: doublePrecision('equal_weight_return_pct').notNull(),
  selectedAssetsJson: text('selected_assets_json').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ many }) => ({
  portfolios: many(portfolios),
  backtestRuns: many(backtestRuns),
  simulatedTrades: many(simulatedTrades),
  optimizationRuns: many(optimizationRuns),
}));

export const portfoliosRelations = relations(portfolios, ({ one, many }) => ({
  owner: one(users, {
    fields: [portfolios.userId],
    references: [users.id],
  }),
  holdings: many(portfolioHoldings),
  trades: many(simulatedTrades),
}));

export const portfolioHoldingsRelations = relations(portfolioHoldings, ({ one }) => ({
  portfolio: one(portfolios, {
    fields: [portfolioHoldings.portfolioId],
    references: [portfolios.id],
  }),
}));

export const backtestRunsRelations = relations(backtestRuns, ({ one, many }) => ({
  user: one(users, {
    fields: [backtestRuns.userId],
    references: [users.id],
  }),
  trades: many(simulatedTrades),
}));

export const simulatedTradesRelations = relations(simulatedTrades, ({ one }) => ({
  user: one(users, {
    fields: [simulatedTrades.userId],
    references: [users.id],
  }),
  portfolio: one(portfolios, {
    fields: [simulatedTrades.portfolioId],
    references: [portfolios.id],
  }),
  backtestRun: one(backtestRuns, {
    fields: [simulatedTrades.backtestRunId],
    references: [backtestRuns.id],
  }),
}));
