import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceDot,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Layers, Play } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { api, extractApiError } from '../lib/api';
import { formatCurrency, formatPct, formatSignedCurrency } from '../lib/format';

interface BacktestMetrics {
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

interface BacktestTrade {
  symbol: string;
  side: 'BUY' | 'SELL';
  date: string;
  price: number;
  quantity: number;
  fee: number;
  pnl: number;
  reason: string;
}

interface EquityPoint {
  date: string;
  price: number;
  equity: number;
  dailyReturnPct: number;
  drawdownPct: number;
  shortSma: number | null;
  longSma: number | null;
}

interface BacktestResponse {
  symbol: string;
  strategyId: string;
  strategyName: string;
  parametersDescription: string;
  metrics: BacktestMetrics;
  trades: BacktestTrade[];
  equityCurve: EquityPoint[];
  persisted?: boolean;
}

const SYMBOLS = ['AURA', 'STRX', 'QNTM', 'VLTG', 'MRDN', 'VANG', 'HLIX', 'VITA', 'SOLR', 'PTRX', 'KINT', 'AERO'];

export function BacktestingPage() {
  const [searchParams] = useSearchParams();
  const [symbol, setSymbol] = useState(searchParams.get('symbol')?.toUpperCase() || 'AURA');
  const [strategy, setStrategy] = useState<'moving_average' | 'mean_reversion' | 'buy_and_hold'>(
    'moving_average'
  );
  const [startDate, setStartDate] = useState('2025-01-02');
  const [endDate, setEndDate] = useState('2026-12-10');
  const [initialInvestment, setInitialInvestment] = useState(100000);
  const [commissionBps, setCommissionBps] = useState(10);

  // Strategy parameters
  const [shortWindow, setShortWindow] = useState(10);
  const [longWindow, setLongWindow] = useState(30);
  const [lookback, setLookback] = useState(20);
  const [entryZ, setEntryZ] = useState(-1.5);
  const [exitZ, setExitZ] = useState(0.5);

  const [result, setResult] = useState<BacktestResponse | null>(null);
  const [comparison, setComparison] = useState<BacktestResponse[] | null>(null);
  const [running, setRunning] = useState(false);
  const [comparing, setComparing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const runBacktest = async () => {
    setRunning(true);
    setError(null);
    try {
      const { data } = await api.post<BacktestResponse>('/backtests/run', {
        symbol,
        strategy,
        startDate,
        endDate,
        initialInvestment: Number(initialInvestment),
        commissionRate: Number(commissionBps) / 10000,
        params: {
          shortWindow: Number(shortWindow),
          longWindow: Number(longWindow),
          lookback: Number(lookback),
          entryZ: Number(entryZ),
          exitZ: Number(exitZ),
        },
      });
      setResult(data);
    } catch (err) {
      setError(extractApiError(err, 'Backtest execution failed.'));
    } finally {
      setRunning(false);
    }
  };

  const runComparison = async () => {
    setComparing(true);
    setError(null);
    try {
      const { data } = await api.post<{ results: BacktestResponse[] }>('/backtests/compare', {
        symbol,
        startDate,
        endDate,
        initialInvestment: Number(initialInvestment),
        commissionRate: Number(commissionBps) / 10000,
        params: {
          shortWindow: Number(shortWindow),
          longWindow: Number(longWindow),
          lookback: Number(lookback),
          entryZ: Number(entryZ),
          exitZ: Number(exitZ),
        },
      });
      setComparison(data.results);
    } catch (err) {
      setError(extractApiError(err, 'Strategy comparison failed.'));
    } finally {
      setComparing(false);
    }
  };

  useEffect(() => {
    runBacktest();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const comparisonChartData = useMemo(() => {
    if (!comparison || comparison.length < 3) return [];
    const base = comparison[0].equityCurve;
    return base.map((pt, idx) => ({
      date: pt.date,
      moving_average: comparison[0].equityCurve[idx]?.equity ?? null,
      mean_reversion: comparison[1].equityCurve[idx]?.equity ?? null,
      buy_and_hold: comparison[2].equityCurve[idx]?.equity ?? null,
    }));
  }, [comparison]);

  return (
    <AppShell>
      <div className="space-y-6">
        <div>
          <h2 className="text-xl font-bold text-white tracking-tight">
            C++20 Strategy Backtesting Engine
          </h2>
          <p className="text-sm text-slate-400 mt-1">
            Polymorphic strategies evaluated strictly on causal history with next-bar open execution,
            slippage, and commission modeling to prevent look-ahead bias.
          </p>
        </div>

        {/* Configuration Bar */}
        <div className="p-6 rounded-xl border border-slate-800 bg-[#0D121B] space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-4">
            <div>
              <label className="block text-xs text-slate-400 mb-1.5">Stock Symbol</label>
              <select
                value={symbol}
                onChange={(e) => setSymbol(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#080B10] border border-slate-800 text-xs font-mono text-white"
              >
                {SYMBOLS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1.5">Trading Strategy</label>
              <select
                value={strategy}
                onChange={(e) =>
                  setStrategy(e.target.value as 'moving_average' | 'mean_reversion' | 'buy_and_hold')
                }
                className="w-full px-3 py-2 rounded-lg bg-[#080B10] border border-slate-800 text-xs text-white"
              >
                <option value="moving_average">Moving Average Crossover</option>
                <option value="mean_reversion">Mean Reversion (Z-Score)</option>
                <option value="buy_and_hold">Buy & Hold Benchmark</option>
              </select>
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1.5">Start Date</label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#080B10] border border-slate-800 text-xs font-mono text-white"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1.5">End Date</label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#080B10] border border-slate-800 text-xs font-mono text-white"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1.5">Initial Capital ($)</label>
              <input
                type="number"
                min={1000}
                step={5000}
                value={initialInvestment}
                onChange={(e) => setInitialInvestment(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg bg-[#080B10] border border-slate-800 text-xs font-mono text-white"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1.5">Commission (bps)</label>
              <input
                type="number"
                min={0}
                max={200}
                value={commissionBps}
                onChange={(e) => setCommissionBps(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg bg-[#080B10] border border-slate-800 text-xs font-mono text-white"
              />
            </div>
          </div>

          {/* Strategy-Specific Parameters */}
          <div className="pt-4 border-t border-slate-800/80 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
            <div className="flex flex-wrap items-center gap-4">
              {strategy === 'moving_average' && (
                <>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Short SMA Window</label>
                    <input
                      type="number"
                      min={2}
                      max={60}
                      value={shortWindow}
                      onChange={(e) => setShortWindow(Number(e.target.value))}
                      className="w-28 px-3 py-2 rounded-lg bg-[#080B10] border border-slate-800 text-xs font-mono text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Long SMA Window</label>
                    <input
                      type="number"
                      min={5}
                      max={200}
                      value={longWindow}
                      onChange={(e) => setLongWindow(Number(e.target.value))}
                      className="w-28 px-3 py-2 rounded-lg bg-[#080B10] border border-slate-800 text-xs font-mono text-white"
                    />
                  </div>
                </>
              )}

              {strategy === 'mean_reversion' && (
                <>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Rolling Lookback</label>
                    <input
                      type="number"
                      min={5}
                      max={100}
                      value={lookback}
                      onChange={(e) => setLookback(Number(e.target.value))}
                      className="w-28 px-3 py-2 rounded-lg bg-[#080B10] border border-slate-800 text-xs font-mono text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Entry Z-Score</label>
                    <input
                      type="number"
                      step="0.1"
                      max={0}
                      value={entryZ}
                      onChange={(e) => setEntryZ(Number(e.target.value))}
                      className="w-28 px-3 py-2 rounded-lg bg-[#080B10] border border-slate-800 text-xs font-mono text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Exit Z-Score</label>
                    <input
                      type="number"
                      step="0.1"
                      value={exitZ}
                      onChange={(e) => setExitZ(Number(e.target.value))}
                      className="w-28 px-3 py-2 rounded-lg bg-[#080B10] border border-slate-800 text-xs font-mono text-white"
                    />
                  </div>
                </>
              )}

              {strategy === 'buy_and_hold' && (
                <p className="text-xs text-slate-400">
                  Buy & Hold enters on bar 2 open and holds full position through end date.
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <button
                type="button"
                disabled={comparing}
                onClick={runComparison}
                className="px-4 py-2.5 rounded-lg border border-slate-700 hover:border-slate-500 text-slate-200 text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap"
              >
                <Layers className="w-3.5 h-3.5" />
                <span>{comparing ? 'Comparing...' : 'Compare All 3 Strategies'}</span>
              </button>
              <button
                type="button"
                disabled={running}
                onClick={runBacktest}
                className="px-5 py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap"
              >
                <Play className="w-3.5 h-3.5" />
                <span>{running ? 'Running C++ Engine...' : 'Run Backtest'}</span>
              </button>
            </div>
          </div>

          {error && (
            <div className="p-3.5 rounded-lg bg-red-950/50 border border-red-900/70 text-xs text-red-300">
              {error}
            </div>
          )}
        </div>

        {/* 8 Core Financial Metrics Grid */}
        {result && (
          <>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="p-4 rounded-xl border border-slate-800 bg-[#0D121B]">
                <p className="text-xs text-slate-400">Final Portfolio Value</p>
                <p className="text-xl font-bold font-mono tabular-nums text-white mt-1">
                  {formatCurrency(result.metrics.finalPortfolioValue)}
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Fees paid: {formatCurrency(result.metrics.totalFeesPaid)}
                </p>
              </div>
              <div className="p-4 rounded-xl border border-slate-800 bg-[#0D121B]">
                <p className="text-xs text-slate-400">Total Return / CAGR</p>
                <p
                  className={`text-xl font-bold font-mono tabular-nums mt-1 ${
                    result.metrics.totalReturnPct >= 0 ? 'text-emerald-400' : 'text-red-400'
                  }`}
                >
                  {formatPct(result.metrics.totalReturnPct)}
                </p>
                <p className="text-xs text-slate-400 font-mono mt-1">
                  CAGR: {formatPct(result.metrics.cagrPct)}
                </p>
              </div>
              <div className="p-4 rounded-xl border border-slate-800 bg-[#0D121B]">
                <p className="text-xs text-slate-400">Sharpe Ratio / Max DD</p>
                <p className="text-xl font-bold font-mono tabular-nums text-white mt-1">
                  {result.metrics.sharpeRatio.toFixed(2)}
                </p>
                <p className="text-xs text-red-400 font-mono mt-1">
                  Max DD: -{result.metrics.maxDrawdownPct.toFixed(2)}%
                </p>
              </div>
              <div className="p-4 rounded-xl border border-slate-800 bg-[#0D121B]">
                <p className="text-xs text-slate-400">Win Rate / Trades</p>
                <p className="text-xl font-bold font-mono tabular-nums text-white mt-1">
                  {result.metrics.winRatePct.toFixed(1)}%
                </p>
                <p className="text-xs text-slate-400 font-mono mt-1">
                  {result.metrics.numberOfTrades} fills · Avg{' '}
                  {formatSignedCurrency(result.metrics.averageProfitPerTrade)}
                </p>
              </div>
            </div>

            {/* Price Chart with Trade Entry & Exit Markers + Equity Curve */}
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
              <div className="xl:col-span-7 p-6 rounded-xl border border-slate-800 bg-[#0D121B]">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h3 className="text-base font-semibold text-white">
                      {result.symbol} Price & Trade Entry / Exit Markers
                    </h3>
                    <p className="text-xs text-slate-400 mt-0.5">
                      {result.strategyName} ({result.parametersDescription}) · Green BUY / Red SELL
                    </p>
                  </div>
                </div>
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={result.equityCurve}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                      <XAxis
                        dataKey="date"
                        tick={{ fill: '#64748B', fontSize: 11 }}
                        tickFormatter={(v: string) => v.slice(2)}
                        minTickGap={30}
                      />
                      <YAxis
                        domain={['auto', 'auto']}
                        tick={{ fill: '#64748B', fontSize: 11 }}
                        tickFormatter={(v: number) => `$${v.toFixed(0)}`}
                        width={52}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#0B0F17',
                          borderColor: '#1E293B',
                          borderRadius: '8px',
                          fontSize: '12px',
                        }}
                        formatter={(v: unknown, name?: string | number) => [formatCurrency(Number(v)), String(name ?? '')]}
                      />
                      <Line
                        type="monotone"
                        dataKey="price"
                        name="Close"
                        stroke="#E2E8F0"
                        strokeWidth={1.75}
                        dot={false}
                      />
                      <Line
                        type="monotone"
                        dataKey="shortSma"
                        name="Short SMA"
                        stroke="#F59E0B"
                        strokeWidth={1.2}
                        dot={false}
                      />
                      <Line
                        type="monotone"
                        dataKey="longSma"
                        name="Long SMA"
                        stroke="#38BDF8"
                        strokeWidth={1.2}
                        dot={false}
                      />
                      {result.trades.map((t, i) => (
                        <ReferenceDot
                          key={`${t.date}-${i}`}
                          x={t.date}
                          y={t.price}
                          r={4.5}
                          fill={t.side === 'BUY' ? '#10B981' : '#EF4444'}
                          stroke="#080B10"
                          strokeWidth={1.5}
                        />
                      ))}
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="xl:col-span-5 p-6 rounded-xl border border-slate-800 bg-[#0D121B] space-y-6">
                <div>
                  <h3 className="text-base font-semibold text-white mb-1">Equity Curve</h3>
                  <p className="text-xs text-slate-400 mb-3">Portfolio mark-to-market value</p>
                  <div className="h-36 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={result.equityCurve}>
                        <defs>
                          <linearGradient id="btEq" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#10B981" stopOpacity={0.28} />
                            <stop offset="95%" stopColor="#10B981" stopOpacity={0} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                        <XAxis dataKey="date" hide />
                        <YAxis
                          domain={['auto', 'auto']}
                          tick={{ fill: '#64748B', fontSize: 10 }}
                          tickFormatter={(v: number) => `$${(v / 1000).toFixed(0)}k`}
                          width={48}
                        />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: '#0B0F17',
                            borderColor: '#1E293B',
                            borderRadius: '8px',
                            fontSize: '12px',
                          }}
                          formatter={(v: unknown) => [formatCurrency(Number(v)), 'Equity']}
                        />
                        <Area
                          type="monotone"
                          dataKey="equity"
                          stroke="#10B981"
                          strokeWidth={1.8}
                          fill="url(#btEq)"
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div>
                  <h3 className="text-sm font-semibold text-white mb-1">Drawdown (%)</h3>
                  <div className="h-28 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart
                        data={result.equityCurve.map((p) => ({
                          date: p.date,
                          dd: -p.drawdownPct,
                        }))}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                        <XAxis
                          dataKey="date"
                          tick={{ fill: '#64748B', fontSize: 10 }}
                          tickFormatter={(v: string) => v.slice(2)}
                          minTickGap={35}
                        />
                        <YAxis
                          tick={{ fill: '#64748B', fontSize: 10 }}
                          tickFormatter={(v: number) => `${v.toFixed(0)}%`}
                          width={48}
                        />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: '#0B0F17',
                            borderColor: '#1E293B',
                            borderRadius: '8px',
                            fontSize: '12px',
                          }}
                          formatter={(v: unknown) => [`${Number(v).toFixed(2)}%`, 'Drawdown']}
                        />
                        <Area
                          type="monotone"
                          dataKey="dd"
                          stroke="#EF4444"
                          fill="#EF4444"
                          fillOpacity={0.18}
                          strokeWidth={1.5}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>
            </div>

            {/* Strategy Comparison Section */}
            {comparison && comparison.length > 0 && (
              <div className="p-6 rounded-xl border border-slate-800 bg-[#0D121B] space-y-5">
                <div>
                  <h3 className="text-base font-semibold text-white">
                    Multi-Strategy Comparison ({symbol})
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Moving Average Crossover (emerald) · Mean Reversion Z-Score (amber) · Buy & Hold
                    (sky blue)
                  </p>
                </div>

                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={comparisonChartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                      <XAxis
                        dataKey="date"
                        tick={{ fill: '#64748B', fontSize: 11 }}
                        tickFormatter={(v: string) => v.slice(2)}
                        minTickGap={32}
                      />
                      <YAxis
                        domain={['auto', 'auto']}
                        tick={{ fill: '#64748B', fontSize: 11 }}
                        tickFormatter={(v: number) => `$${(v / 1000).toFixed(0)}k`}
                        width={54}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#0B0F17',
                          borderColor: '#1E293B',
                          borderRadius: '8px',
                          fontSize: '12px',
                        }}
                        formatter={(v: unknown, name?: string | number) => [formatCurrency(Number(v)), String(name ?? '')]}
                      />
                      <Line
                        type="monotone"
                        dataKey="moving_average"
                        name="Moving Average"
                        stroke="#10B981"
                        strokeWidth={2}
                        dot={false}
                      />
                      <Line
                        type="monotone"
                        dataKey="mean_reversion"
                        name="Mean Reversion"
                        stroke="#F59E0B"
                        strokeWidth={2}
                        dot={false}
                      />
                      <Line
                        type="monotone"
                        dataKey="buy_and_hold"
                        name="Buy & Hold"
                        stroke="#38BDF8"
                        strokeWidth={1.7}
                        strokeDasharray="4 4"
                        dot={false}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-800 text-slate-400">
                        <th className="py-2.5 pr-4 font-medium">Strategy</th>
                        <th className="py-2.5 px-3 font-medium text-right">Final Value</th>
                        <th className="py-2.5 px-3 font-medium text-right">Total Return</th>
                        <th className="py-2.5 px-3 font-medium text-right">CAGR</th>
                        <th className="py-2.5 px-3 font-medium text-right">Sharpe</th>
                        <th className="py-2.5 px-3 font-medium text-right">Max DD</th>
                        <th className="py-2.5 px-3 font-medium text-right">Win Rate</th>
                        <th className="py-2.5 pl-3 font-medium text-right">Trades</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70">
                      {comparison.map((c) => (
                        <tr key={c.strategyId} className="hover:bg-slate-900/50">
                          <td className="py-2.5 pr-4 font-medium text-white">{c.strategyName}</td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-200">
                            {formatCurrency(c.metrics.finalPortfolioValue)}
                          </td>
                          <td
                            className={`py-2.5 px-3 text-right font-mono tabular-nums font-medium ${
                              c.metrics.totalReturnPct >= 0 ? 'text-emerald-400' : 'text-red-400'
                            }`}
                          >
                            {formatPct(c.metrics.totalReturnPct)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-300">
                            {formatPct(c.metrics.cagrPct)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-white">
                            {c.metrics.sharpeRatio.toFixed(2)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-red-400">
                            -{c.metrics.maxDrawdownPct.toFixed(2)}%
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-300">
                            {c.metrics.winRatePct.toFixed(1)}%
                          </td>
                          <td className="py-2.5 pl-3 text-right font-mono tabular-nums text-slate-300">
                            {c.metrics.numberOfTrades}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Generated Trades Table */}
            <div className="p-6 rounded-xl border border-slate-800 bg-[#0D121B]">
              <h3 className="text-base font-semibold text-white mb-1">
                Generated Simulated Trades ({result.trades.length})
              </h3>
              <p className="text-xs text-slate-400 mb-4">
                {result.persisted
                  ? 'Saved automatically to PostgreSQL backtest_runs & simulated_trades.'
                  : 'Sign in to persist backtest runs and trade fills to PostgreSQL.'}
              </p>
              {result.trades.length === 0 ? (
                <p className="text-sm text-slate-500 py-4">
                  No trades triggered with the selected parameters and date range.
                </p>
              ) : (
                <div className="overflow-x-auto max-h-80 overflow-y-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="sticky top-0 bg-[#0D121B]">
                      <tr className="border-b border-slate-800 text-slate-400">
                        <th className="py-2.5 pr-4 font-medium">Execution Date</th>
                        <th className="py-2.5 px-3 font-medium">Side</th>
                        <th className="py-2.5 px-3 font-medium text-right">Fill Price</th>
                        <th className="py-2.5 px-3 font-medium text-right">Shares</th>
                        <th className="py-2.5 px-3 font-medium text-right">Fee</th>
                        <th className="py-2.5 px-3 font-medium text-right">Realized P&L</th>
                        <th className="py-2.5 pl-3 font-medium">Signal Reason</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70">
                      {result.trades.map((t, i) => (
                        <tr key={`${t.date}-${i}`} className="hover:bg-slate-900/50">
                          <td className="py-2.5 pr-4 font-mono text-slate-300">{t.date}</td>
                          <td
                            className={`py-2.5 px-3 font-mono font-semibold ${
                              t.side === 'BUY' ? 'text-emerald-400' : 'text-red-400'
                            }`}
                          >
                            {t.side}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-white">
                            {formatCurrency(t.price)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-300">
                            {t.quantity.toFixed(2)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-400">
                            {formatCurrency(t.fee)}
                          </td>
                          <td
                            className={`py-2.5 px-3 text-right font-mono tabular-nums ${
                              t.pnl > 0
                                ? 'text-emerald-400'
                                : t.pnl < 0
                                ? 'text-red-400'
                                : 'text-slate-500'
                            }`}
                          >
                            {t.side === 'SELL' ? formatSignedCurrency(t.pnl) : '—'}
                          </td>
                          <td className="py-2.5 pl-3 text-slate-400">{t.reason}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </AppShell>
  );
}
