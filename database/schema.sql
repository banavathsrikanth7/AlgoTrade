-- AlgoTrade PostgreSQL Schema (mirrors src/db/schema.ts for Docker / standalone deployments)

CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  uid TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  password_hash TEXT,
  role TEXT NOT NULL DEFAULT 'analyst',
  risk_profile TEXT NOT NULL DEFAULT 'moderate',
  default_capital DOUBLE PRECISION NOT NULL DEFAULT 100000,
  commission_bps DOUBLE PRECISION NOT NULL DEFAULT 10,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS portfolios (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  initial_cash DOUBLE PRECISION NOT NULL DEFAULT 100000,
  cash_balance DOUBLE PRECISION NOT NULL DEFAULT 100000,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS portfolio_holdings (
  id SERIAL PRIMARY KEY,
  portfolio_id INTEGER NOT NULL REFERENCES portfolios(id) ON DELETE CASCADE,
  symbol TEXT NOT NULL,
  quantity DOUBLE PRECISION NOT NULL,
  avg_cost DOUBLE PRECISION NOT NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS backtest_runs (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  symbol TEXT NOT NULL,
  strategy TEXT NOT NULL,
  parameters_json TEXT NOT NULL,
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  initial_investment DOUBLE PRECISION NOT NULL,
  final_portfolio_value DOUBLE PRECISION NOT NULL,
  total_return_pct DOUBLE PRECISION NOT NULL,
  cagr_pct DOUBLE PRECISION NOT NULL,
  sharpe_ratio DOUBLE PRECISION NOT NULL,
  max_drawdown_pct DOUBLE PRECISION NOT NULL,
  win_rate_pct DOUBLE PRECISION NOT NULL,
  number_of_trades INTEGER NOT NULL,
  average_profit_per_trade DOUBLE PRECISION NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS simulated_trades (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  portfolio_id INTEGER REFERENCES portfolios(id) ON DELETE SET NULL,
  backtest_run_id INTEGER REFERENCES backtest_runs(id) ON DELETE SET NULL,
  symbol TEXT NOT NULL,
  side TEXT NOT NULL,
  trade_date TEXT NOT NULL,
  price DOUBLE PRECISION NOT NULL,
  quantity DOUBLE PRECISION NOT NULL,
  fee DOUBLE PRECISION NOT NULL DEFAULT 0,
  pnl DOUBLE PRECISION NOT NULL DEFAULT 0,
  strategy TEXT NOT NULL DEFAULT 'manual',
  reason TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS optimization_runs (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  budget DOUBLE PRECISION NOT NULL,
  total_allocated DOUBLE PRECISION NOT NULL,
  remaining_budget DOUBLE PRECISION NOT NULL,
  expected_return_pct DOUBLE PRECISION NOT NULL,
  equal_weight_return_pct DOUBLE PRECISION NOT NULL,
  selected_assets_json TEXT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_portfolios_user_id ON portfolios(user_id);
CREATE INDEX IF NOT EXISTS idx_holdings_portfolio_id ON portfolio_holdings(portfolio_id);
CREATE INDEX IF NOT EXISTS idx_backtests_user_id ON backtest_runs(user_id);
CREATE INDEX IF NOT EXISTS idx_trades_user_id ON simulated_trades(user_id);
CREATE INDEX IF NOT EXISTS idx_trades_symbol ON simulated_trades(symbol);
