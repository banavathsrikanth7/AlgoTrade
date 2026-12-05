import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowUpRight, Plus } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { useAuth } from '../context/AuthContext';
import { api, extractApiError } from '../lib/api';
import { formatCurrency, formatPct, formatSignedCurrency, strategyLabel } from '../lib/format';

interface DashboardSummary {
  authenticated: boolean;
  isSynthetic: boolean;
  portfolioValue: number;
  totalInvestment: number;
  totalProfitLoss: number;
  totalProfitLossPct: number;
  dailyReturnPct: number;
  cashBalance: number;
  portfolioGrowth: Array<{ date: string; portfolioValue: number; benchmarkValue: number }>;
  assetAllocation: Array<{ symbol: string; sector: string; value: number; weightPct: number }>;
  topStocks: Array<{
    symbol: string;
    name: string;
    sector: string;
    latestPrice: number;
    dailyChangePct: number;
    totalReturnPct: number;
  }>;
  recentTrades: Array<{
    id: number;
    symbol: string;
    side: string;
    tradeDate: string;
    price: number;
    quantity: number;
    pnl: number;
    strategy: string;
  }>;
  portfolios?: Array<{
    id: number;
    name: string;
    cashBalance: number;
    totalValue: number;
  }>;
  marketOverview: {
    totalTrackedSymbols: number;
    advancers: number;
    decliners: number;
    avgDailyReturnPct: number;
    avgAnnualVolPct: number;
    asOfDate: string;
  };
}

const ALLOC_COLORS = ['#10B981', '#38BDF8', '#F59E0B', '#A78BFA', '#F472B6', '#64748B'];

export function DashboardPage() {
  const { user } = useAuth();
  const [data, setData] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Simulated order form state
  const [orderPortfolioId, setOrderPortfolioId] = useState<number>(0);
  const [orderSymbol, setOrderSymbol] = useState('AURA');
  const [orderSide, setOrderSide] = useState<'BUY' | 'SELL'>('BUY');
  const [orderQty, setOrderQty] = useState('10');
  const [orderMsg, setOrderMsg] = useState<string | null>(null);
  const [orderError, setOrderError] = useState<string | null>(null);
  const [submittingOrder, setSubmittingOrder] = useState(false);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get<DashboardSummary>('/dashboard/summary');
      setData(res.data);
      if (res.data.portfolios && res.data.portfolios.length > 0 && orderPortfolioId === 0) {
        setOrderPortfolioId(res.data.portfolios[0].id);
      }
    } catch (err) {
      setError(extractApiError(err, 'Failed to load dashboard summary.'));
    } finally {
      setLoading(false);
    }
  }, [orderPortfolioId]);

  useEffect(() => {
    loadDashboard();
  }, [user, loadDashboard]);

  const handleSimulatedOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orderPortfolioId) return;
    setSubmittingOrder(true);
    setOrderMsg(null);
    setOrderError(null);
    try {
      await api.post(`/portfolios/${orderPortfolioId}/orders`, {
        symbol: orderSymbol,
        side: orderSide,
        quantity: Number(orderQty),
      });
      setOrderMsg(`Executed simulated ${orderSide} for ${orderQty} shares of ${orderSymbol}.`);
      await loadDashboard();
    } catch (err) {
      setOrderError(extractApiError(err, 'Order rejected.'));
    } finally {
      setSubmittingOrder(false);
    }
  };

  return (
    <AppShell>
      {loading && !data ? (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-28 rounded-xl border border-slate-800 bg-[#0D121B] animate-pulse" />
            ))}
          </div>
          <div className="h-80 rounded-xl border border-slate-800 bg-[#0D121B] animate-pulse" />
        </div>
      ) : error ? (
        <div className="p-6 rounded-xl border border-red-900/60 bg-red-950/30 text-sm text-red-300">
          {error}
        </div>
      ) : data ? (
        <div className="space-y-6">
          {/* Guest Notice */}
          {!data.authenticated && (
            <div className="px-5 py-3.5 rounded-xl border border-slate-800 bg-[#0D121B] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-xs text-slate-300">
                Viewing synthetic preview portfolio. Sign in to execute simulated orders and persist
                portfolios, backtests, and trades in PostgreSQL.
              </p>
              <Link
                to="/auth"
                className="text-xs font-semibold text-emerald-400 hover:text-emerald-300 whitespace-nowrap"
              >
                Sign In or Register
              </Link>
            </div>
          )}

          {/* KPI Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-5 rounded-xl border border-slate-800 bg-[#0D121B]">
              <p className="text-xs text-slate-400 mb-2">Total Portfolio Value</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-white">
                {formatCurrency(data.portfolioValue)}
              </p>
              <p className="text-xs text-slate-500 mt-1.5 font-mono tabular-nums">
                Cash: {formatCurrency(data.cashBalance)}
              </p>
            </div>

            <div className="p-5 rounded-xl border border-slate-800 bg-[#0D121B]">
              <p className="text-xs text-slate-400 mb-2">Total Investment</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-white">
                {formatCurrency(data.totalInvestment)}
              </p>
              <p className="text-xs text-slate-500 mt-1.5">
                Initial synthetic capital base
              </p>
            </div>

            <div className="p-5 rounded-xl border border-slate-800 bg-[#0D121B]">
              <p className="text-xs text-slate-400 mb-2">Total Profit / Loss</p>
              <p
                className={`text-2xl font-bold font-mono tabular-nums ${
                  data.totalProfitLoss >= 0 ? 'text-emerald-400' : 'text-red-400'
                }`}
              >
                {formatSignedCurrency(data.totalProfitLoss)}
              </p>
              <p
                className={`text-xs mt-1.5 font-mono tabular-nums ${
                  data.totalProfitLossPct >= 0 ? 'text-emerald-400/90' : 'text-red-400/90'
                }`}
              >
                {formatPct(data.totalProfitLossPct)} cumulative
              </p>
            </div>

            <div className="p-5 rounded-xl border border-slate-800 bg-[#0D121B]">
              <p className="text-xs text-slate-400 mb-2">Daily Portfolio Return</p>
              <p
                className={`text-2xl font-bold font-mono tabular-nums ${
                  data.dailyReturnPct >= 0 ? 'text-emerald-400' : 'text-red-400'
                }`}
              >
                {formatPct(data.dailyReturnPct)}
              </p>
              <p className="text-xs text-slate-500 mt-1.5">
                Market breadth: {data.marketOverview.advancers} up / {data.marketOverview.decliners} down
              </p>
            </div>
          </div>

          {/* Primary Charts Row */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
            {/* Portfolio Growth Area Chart */}
            <div className="xl:col-span-8 p-6 rounded-xl border border-slate-800 bg-[#0D121B]">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-5">
                <div>
                  <h2 className="text-base font-semibold text-white">Portfolio Growth vs. Synthetic Index</h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    90-session mark-to-market curve · As of {data.marketOverview.asOfDate}
                  </p>
                </div>
                <div className="flex items-center gap-4 text-xs text-slate-400">
                  <span className="text-emerald-400 font-medium">Portfolio</span>
                  <span aria-hidden="true">·</span>
                  <span className="text-sky-400 font-medium">Synthetic Index</span>
                </div>
              </div>
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={data.portfolioGrowth}>
                    <defs>
                      <linearGradient id="portGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#10B981" stopOpacity={0.28} />
                        <stop offset="95%" stopColor="#10B981" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                    <XAxis
                      dataKey="date"
                      tick={{ fill: '#64748B', fontSize: 11 }}
                      tickFormatter={(v: string) => v.slice(5)}
                      minTickGap={28}
                    />
                    <YAxis
                      tick={{ fill: '#64748B', fontSize: 11 }}
                      tickFormatter={(v: number) => `$${(v / 1000).toFixed(0)}k`}
                      domain={['auto', 'auto']}
                      width={56}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0B0F17',
                        borderColor: '#1E293B',
                        borderRadius: '8px',
                        fontSize: '12px',
                      }}
                      formatter={(value: unknown, name?: string | number) => [
                        formatCurrency(Number(value)),
                        name === 'portfolioValue' ? 'Portfolio' : 'Benchmark',
                      ]}
                    />
                    <Area
                      type="monotone"
                      dataKey="portfolioValue"
                      stroke="#10B981"
                      strokeWidth={2}
                      fill="url(#portGrad)"
                    />
                    <Area
                      type="monotone"
                      dataKey="benchmarkValue"
                      stroke="#38BDF8"
                      strokeWidth={1.5}
                      strokeDasharray="4 4"
                      fill="none"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Asset Allocation Pie Chart */}
            <div className="xl:col-span-4 p-6 rounded-xl border border-slate-800 bg-[#0D121B] flex flex-col">
              <div className="mb-4">
                <h2 className="text-base font-semibold text-white">Asset Allocation</h2>
                <p className="text-xs text-slate-400 mt-0.5">Holdings & cash weighting</p>
              </div>
              <div className="h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={data.assetAllocation}
                      dataKey="value"
                      nameKey="symbol"
                      cx="50%"
                      cy="50%"
                      innerRadius={52}
                      outerRadius={80}
                      paddingAngle={2}
                    >
                      {data.assetAllocation.map((entry, idx) => (
                        <Cell
                          key={entry.symbol}
                          fill={ALLOC_COLORS[idx % ALLOC_COLORS.length]}
                        />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0B0F17',
                        borderColor: '#1E293B',
                        borderRadius: '8px',
                        fontSize: '12px',
                      }}
                      formatter={(val: unknown) => formatCurrency(Number(val))}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-4 divide-y divide-slate-800/70 text-xs">
                {data.assetAllocation.map((item, idx) => (
                  <div key={item.symbol} className="py-2 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-sm shrink-0"
                        style={{ backgroundColor: ALLOC_COLORS[idx % ALLOC_COLORS.length] }}
                      />
                      <span className="font-mono font-semibold text-slate-200">{item.symbol}</span>
                      <span className="text-slate-500 truncate">{item.sector}</span>
                    </div>
                    <span className="font-mono tabular-nums text-slate-300 shrink-0">
                      {item.weightPct.toFixed(1)}%
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Quick Simulated Order + Market Overview */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 p-6 rounded-xl border border-slate-800 bg-[#0D121B]">
              <h2 className="text-base font-semibold text-white mb-1">
                Simulated Order Ticket
              </h2>
              <p className="text-xs text-slate-400 mb-5">
                Execute synthetic buy/sell orders persisted in PostgreSQL (0.10% simulated fee).
              </p>

              {!data.authenticated ? (
                <div className="py-6 text-sm text-slate-400 space-y-3">
                  <p>Sign in to place simulated orders and track custom portfolios.</p>
                  <Link
                    to="/auth"
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-semibold"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Sign In to Trade</span>
                  </Link>
                </div>
              ) : (
                <form onSubmit={handleSimulatedOrder} className="space-y-4">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs text-slate-400 mb-1.5">Portfolio</label>
                      <select
                        value={orderPortfolioId}
                        onChange={(e) => setOrderPortfolioId(Number(e.target.value))}
                        className="w-full px-3 py-2 rounded-lg bg-[#080B10] border border-slate-800 text-xs text-white"
                      >
                        {data.portfolios?.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs text-slate-400 mb-1.5">Symbol</label>
                      <select
                        value={orderSymbol}
                        onChange={(e) => setOrderSymbol(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg bg-[#080B10] border border-slate-800 text-xs font-mono text-white"
                      >
                        {['AURA', 'STRX', 'QNTM', 'VLTG', 'MRDN', 'VANG', 'HLIX', 'VITA', 'SOLR', 'PTRX', 'KINT', 'AERO'].map(
                          (sym) => (
                            <option key={sym} value={sym}>
                              {sym}
                            </option>
                          )
                        )}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs text-slate-400 mb-1.5">Side</label>
                      <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[#080B10] border border-slate-800">
                        <button
                          type="button"
                          onClick={() => setOrderSide('BUY')}
                          className={`py-1.5 text-xs font-semibold rounded ${
                            orderSide === 'BUY'
                              ? 'bg-emerald-500/20 text-emerald-400'
                              : 'text-slate-400'
                          }`}
                        >
                          BUY
                        </button>
                        <button
                          type="button"
                          onClick={() => setOrderSide('SELL')}
                          className={`py-1.5 text-xs font-semibold rounded ${
                            orderSide === 'SELL' ? 'bg-red-500/20 text-red-400' : 'text-slate-400'
                          }`}
                        >
                          SELL
                        </button>
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs text-slate-400 mb-1.5">Quantity</label>
                      <input
                        type="number"
                        min={1}
                        step="1"
                        value={orderQty}
                        onChange={(e) => setOrderQty(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg bg-[#080B10] border border-slate-800 text-xs font-mono text-white"
                      />
                    </div>
                  </div>

                  {orderError && <p className="text-xs text-red-400">{orderError}</p>}
                  {orderMsg && <p className="text-xs text-emerald-400">{orderMsg}</p>}

                  <button
                    type="submit"
                    disabled={submittingOrder}
                    className="w-full py-2.5 px-4 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-semibold text-xs transition-colors"
                  >
                    {submittingOrder ? 'Executing...' : `Submit Simulated ${orderSide} Order`}
                  </button>
                </form>
              )}
            </div>

            {/* Top-Performing Stocks */}
            <div className="lg:col-span-7 p-6 rounded-xl border border-slate-800 bg-[#0D121B]">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="text-base font-semibold text-white">Top-Performing Stocks</h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Ranked by C++20 TradingEngine · Synthetic 2-year total return
                  </p>
                </div>
                <Link
                  to="/stocks"
                  className="text-xs font-medium text-emerald-400 hover:text-emerald-300 inline-flex items-center gap-1"
                >
                  <span>Full Explorer</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </Link>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-800 text-slate-400">
                      <th className="py-2.5 pr-4 font-medium">Symbol</th>
                      <th className="py-2.5 px-3 font-medium">Sector</th>
                      <th className="py-2.5 px-3 font-medium text-right">Price</th>
                      <th className="py-2.5 px-3 font-medium text-right">1D</th>
                      <th className="py-2.5 pl-3 font-medium text-right">2Y Return</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {data.topStocks.map((s) => (
                      <tr key={s.symbol} className="hover:bg-slate-900/50">
                        <td className="py-2.5 pr-4">
                          <Link
                            to={`/stocks/${s.symbol}`}
                            className="font-mono font-semibold text-white hover:text-emerald-400"
                          >
                            {s.symbol}
                          </Link>
                          <span className="text-slate-500 ml-2 hidden sm:inline">{s.name}</span>
                        </td>
                        <td className="py-2.5 px-3 text-slate-400">{s.sector}</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-200">
                          {formatCurrency(s.latestPrice)}
                        </td>
                        <td
                          className={`py-2.5 px-3 text-right font-mono tabular-nums ${
                            s.dailyChangePct >= 0 ? 'text-emerald-400' : 'text-red-400'
                          }`}
                        >
                          {formatPct(s.dailyChangePct)}
                        </td>
                        <td
                          className={`py-2.5 pl-3 text-right font-mono tabular-nums font-medium ${
                            s.totalReturnPct >= 0 ? 'text-emerald-400' : 'text-red-400'
                          }`}
                        >
                          {formatPct(s.totalReturnPct)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Recent Simulated Trades */}
          <div className="p-6 rounded-xl border border-slate-800 bg-[#0D121B]">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-base font-semibold text-white">Recent Simulated Trades</h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Latest backtest and manual portfolio executions recorded in PostgreSQL
                </p>
              </div>
              <Link
                to="/trades"
                className="text-xs font-medium text-emerald-400 hover:text-emerald-300"
              >
                View All Trades
              </Link>
            </div>

            {data.recentTrades.length === 0 ? (
              <div className="py-8 text-center text-sm text-slate-400">
                No simulated trades recorded yet. Sign in or run a strategy backtest to populate
                your trade ledger.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-800 text-slate-400">
                      <th className="py-2.5 pr-4 font-medium">Date</th>
                      <th className="py-2.5 px-3 font-medium">Symbol</th>
                      <th className="py-2.5 px-3 font-medium">Side</th>
                      <th className="py-2.5 px-3 font-medium">Strategy</th>
                      <th className="py-2.5 px-3 font-medium text-right">Qty</th>
                      <th className="py-2.5 px-3 font-medium text-right">Price</th>
                      <th className="py-2.5 pl-3 font-medium text-right">Realized P&L</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {data.recentTrades.map((t) => (
                      <tr key={t.id} className="hover:bg-slate-900/50">
                        <td className="py-2.5 pr-4 font-mono text-slate-400">{t.tradeDate}</td>
                        <td className="py-2.5 px-3 font-mono font-semibold text-white">{t.symbol}</td>
                        <td
                          className={`py-2.5 px-3 font-mono font-semibold ${
                            t.side === 'BUY' ? 'text-emerald-400' : 'text-red-400'
                          }`}
                        >
                          {t.side}
                        </td>
                        <td className="py-2.5 px-3 text-slate-400">{strategyLabel(t.strategy)}</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-200">
                          {t.quantity.toFixed(2)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-200">
                          {formatCurrency(t.price)}
                        </td>
                        <td
                          className={`py-2.5 pl-3 text-right font-mono tabular-nums ${
                            t.pnl > 0
                              ? 'text-emerald-400'
                              : t.pnl < 0
                              ? 'text-red-400'
                              : 'text-slate-500'
                          }`}
                        >
                          {t.side === 'SELL' ? formatSignedCurrency(t.pnl) : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      ) : null}
    </AppShell>
  );
}
