import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AppShell } from '../components/AppShell';
import { useAuth } from '../context/AuthContext';
import { api, extractApiError } from '../lib/api';
import { formatCurrency, formatPct, formatSignedCurrency, strategyLabel } from '../lib/format';

interface PerformancePayload {
  authenticated: boolean;
  summary: {
    totalBacktestsRun: number;
    avgSharpeRatio: number;
    avgMaxDrawdownPct: number;
    closedTradesCount: number;
    winRatePct: number;
    totalRealizedPnl: number;
  };
  backtests: Array<{
    id: number;
    symbol: string;
    strategy: string;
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
  }>;
  sectorPerformance: Array<{
    sector: string;
    count: number;
    avgReturnPct: number;
    avgVolPct: number;
  }>;
  dailyReturnHistogram: Array<{ bucket: string; count: number }>;
  drawdownSeries: Array<{ date: string; drawdownPct: number; dailyReturnPct: number }>;
}

export function PerformanceAnalyticsPage() {
  const { user } = useAuth();
  const [data, setData] = useState<PerformancePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    api
      .get<PerformancePayload>('/analytics/performance')
      .then((res) => {
        setData(res.data);
        setError(null);
      })
      .catch((err) => setError(extractApiError(err, 'Failed to load analytics.')))
      .finally(() => setLoading(false));
  }, [user]);

  return (
    <AppShell>
      {loading && !data ? (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-24 rounded-xl border border-slate-800 bg-[#0D121B] animate-pulse" />
            ))}
          </div>
          <div className="h-72 rounded-xl border border-slate-800 bg-[#0D121B] animate-pulse" />
        </div>
      ) : error ? (
        <div className="p-6 rounded-xl border border-red-900/60 bg-red-950/30 text-sm text-red-300">
          {error}
        </div>
      ) : data ? (
        <div className="space-y-6">
          <div>
            <h2 className="text-xl font-bold text-white tracking-tight">Performance Analytics</h2>
            <p className="text-sm text-slate-400 mt-1">
              Risk-adjusted metrics, drawdown underwater profile, daily return distribution, and
              persisted PostgreSQL backtest archive.
            </p>
          </div>

          {/* KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-5 rounded-xl border border-slate-800 bg-[#0D121B]">
              <p className="text-xs text-slate-400">Saved Backtests</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-white mt-1">
                {data.summary.totalBacktestsRun}
              </p>
              <p className="text-xs text-slate-500 mt-1">Persisted in PostgreSQL</p>
            </div>
            <div className="p-5 rounded-xl border border-slate-800 bg-[#0D121B]">
              <p className="text-xs text-slate-400">Average Sharpe Ratio</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-emerald-400 mt-1">
                {data.summary.avgSharpeRatio.toFixed(2)}
              </p>
              <p className="text-xs text-slate-500 mt-1">Annualized (Rf = 2.0%)</p>
            </div>
            <div className="p-5 rounded-xl border border-slate-800 bg-[#0D121B]">
              <p className="text-xs text-slate-400">Average Max Drawdown</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-red-400 mt-1">
                -{data.summary.avgMaxDrawdownPct.toFixed(2)}%
              </p>
              <p className="text-xs text-slate-500 mt-1">Peak-to-trough risk</p>
            </div>
            <div className="p-5 rounded-xl border border-slate-800 bg-[#0D121B]">
              <p className="text-xs text-slate-400">Closed Trades Realized P&L</p>
              <p
                className={`text-2xl font-bold font-mono tabular-nums mt-1 ${
                  data.summary.totalRealizedPnl >= 0 ? 'text-emerald-400' : 'text-red-400'
                }`}
              >
                {formatSignedCurrency(data.summary.totalRealizedPnl)}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Win rate: {data.summary.winRatePct.toFixed(1)}% ({data.summary.closedTradesCount}{' '}
                closed)
              </p>
            </div>
          </div>

          {/* Drawdown & Daily Returns Charts */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
            <div className="xl:col-span-7 p-6 rounded-xl border border-slate-800 bg-[#0D121B]">
              <h3 className="text-base font-semibold text-white mb-1">
                Synthetic Benchmark Drawdown Profile
              </h3>
              <p className="text-xs text-slate-400 mb-4">
                Underwater equity drawdown (%) across 504 synthetic trading sessions
              </p>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={data.drawdownSeries}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                    <XAxis
                      dataKey="date"
                      tick={{ fill: '#64748B', fontSize: 11 }}
                      tickFormatter={(v: string) => v.slice(2)}
                      minTickGap={30}
                    />
                    <YAxis
                      tick={{ fill: '#64748B', fontSize: 11 }}
                      tickFormatter={(v: number) => `${v}%`}
                      width={44}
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
                      dataKey="drawdownPct"
                      stroke="#EF4444"
                      fill="#EF4444"
                      fillOpacity={0.2}
                      strokeWidth={1.6}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="xl:col-span-5 p-6 rounded-xl border border-slate-800 bg-[#0D121B]">
              <h3 className="text-base font-semibold text-white mb-1">
                Daily Returns Distribution
              </h3>
              <p className="text-xs text-slate-400 mb-4">Frequency of daily return buckets</p>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.dailyReturnHistogram}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                    <XAxis dataKey="bucket" tick={{ fill: '#94A3B8', fontSize: 10 }} />
                    <YAxis tick={{ fill: '#64748B', fontSize: 11 }} width={36} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0B0F17',
                        borderColor: '#1E293B',
                        borderRadius: '8px',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="count" name="Sessions" fill="#38BDF8" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Sector Return vs Volatility */}
          <div className="p-6 rounded-xl border border-slate-800 bg-[#0D121B]">
            <h3 className="text-base font-semibold text-white mb-1">
              Sector Return vs. Annualized Volatility
            </h3>
            <p className="text-xs text-slate-400 mb-4">
              Average 2-year return (%) compared to annualized volatility (%) across synthetic
              sectors
            </p>
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.sectorPerformance}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                  <XAxis dataKey="sector" tick={{ fill: '#94A3B8', fontSize: 11 }} />
                  <YAxis
                    tick={{ fill: '#64748B', fontSize: 11 }}
                    tickFormatter={(v: number) => `${v}%`}
                    width={46}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0B0F17',
                      borderColor: '#1E293B',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                    formatter={(v: unknown, name?: string | number) => [`${v}%`, String(name ?? '')]}
                  />
                  <Bar
                    dataKey="avgReturnPct"
                    name="Avg 2Y Return"
                    fill="#10B981"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="avgVolPct"
                    name="Avg Ann. Volatility"
                    fill="#F59E0B"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Saved Backtest Archive */}
          <div className="p-6 rounded-xl border border-slate-800 bg-[#0D121B]">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-base font-semibold text-white">Persisted Backtest Archive</h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Historical strategy simulations saved to your PostgreSQL account
                </p>
              </div>
              <Link
                to="/backtesting"
                className="text-xs font-semibold text-emerald-400 hover:text-emerald-300"
              >
                New Backtest
              </Link>
            </div>

            {data.backtests.length === 0 ? (
              <p className="text-sm text-slate-400 py-6 text-center">
                {data.authenticated
                  ? 'No backtests saved yet. Run any strategy on the Backtesting page to record it here.'
                  : 'Sign in and run a strategy backtest to archive performance results in PostgreSQL.'}
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-800 text-slate-400">
                      <th className="py-2.5 pr-4 font-medium">Symbol</th>
                      <th className="py-2.5 px-3 font-medium">Strategy</th>
                      <th className="py-2.5 px-3 font-medium">Window</th>
                      <th className="py-2.5 px-3 font-medium text-right">Final Value</th>
                      <th className="py-2.5 px-3 font-medium text-right">Return</th>
                      <th className="py-2.5 px-3 font-medium text-right">CAGR</th>
                      <th className="py-2.5 px-3 font-medium text-right">Sharpe</th>
                      <th className="py-2.5 px-3 font-medium text-right">Max DD</th>
                      <th className="py-2.5 pl-3 font-medium text-right">Trades</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {data.backtests.map((b) => (
                      <tr key={b.id} className="hover:bg-slate-900/50">
                        <td className="py-2.5 pr-4 font-mono font-semibold text-white">
                          {b.symbol}
                        </td>
                        <td className="py-2.5 px-3 text-slate-300">{strategyLabel(b.strategy)}</td>
                        <td className="py-2.5 px-3 font-mono text-slate-500">
                          {b.startDate} → {b.endDate}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-white">
                          {formatCurrency(b.finalPortfolioValue)}
                        </td>
                        <td
                          className={`py-2.5 px-3 text-right font-mono tabular-nums font-medium ${
                            b.totalReturnPct >= 0 ? 'text-emerald-400' : 'text-red-400'
                          }`}
                        >
                          {formatPct(b.totalReturnPct)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-300">
                          {formatPct(b.cagrPct)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-200">
                          {b.sharpeRatio.toFixed(2)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-red-400">
                          -{b.maxDrawdownPct.toFixed(2)}%
                        </td>
                        <td className="py-2.5 pl-3 text-right font-mono tabular-nums text-slate-400">
                          {b.numberOfTrades}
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
