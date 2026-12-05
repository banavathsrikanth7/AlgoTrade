import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Line, LineChart, ResponsiveContainer } from 'recharts';
import { ArrowUpRight, Search } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { api, extractApiError } from '../lib/api';
import { formatCurrency, formatPct } from '../lib/format';

interface StockCatalogItem {
  symbol: string;
  name: string;
  sector: string;
  description: string;
  marketCapBillions: number;
  lotSize: number;
  latestPrice: number;
  dailyChangePct: number;
  totalReturnPct: number;
  annualizedVolatilityPct: number;
  high52w: number;
  low52w: number;
  sparkline: Array<{ date: string; close: number }>;
}

export function StockExplorerPage() {
  const [items, setItems] = useState<StockCatalogItem[]>([]);
  const [sectors, setSectors] = useState<string[]>([]);
  const [selectedSector, setSelectedSector] = useState('all');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState('performance_desc');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .get('/stocks', {
        params: {
          sector: selectedSector,
          search: search || undefined,
          sortBy,
          limit: 50,
        },
      })
      .then((res) => {
        if (!active) return;
        setItems(res.data.items || []);
        setSectors(res.data.sectors || []);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(extractApiError(err, 'Failed to load stock explorer.'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedSector, search, sortBy]);

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-white tracking-tight">Synthetic Stock Explorer</h2>
            <p className="text-sm text-slate-400 mt-1">
              12 multi-sector synthetic equities ranked via C++20 TradingEngine · Click any symbol for
              Segment Tree, Binary Search & Dynamic Programming analytics.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter symbol or company..."
                className="pl-9 pr-3.5 py-2 rounded-lg bg-[#0D121B] border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500 w-56"
              />
            </div>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              aria-label="Sort stocks"
              className="px-3 py-2 rounded-lg bg-[#0D121B] border border-slate-800 text-xs text-slate-200 focus:outline-none focus:border-emerald-500"
            >
              <option value="performance_desc">Sort: 2Y Return (High → Low)</option>
              <option value="performance_asc">Sort: 2Y Return (Low → High)</option>
              <option value="volatility_asc">Sort: Volatility (Low → High)</option>
              <option value="marketcap_desc">Sort: Market Cap (High → Low)</option>
            </select>
          </div>
        </div>

        {/* Sector Filter Bar */}
        <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-lg bg-[#0D121B] border border-slate-800 w-fit">
          {['all', ...sectors].map((sec) => (
            <button
              key={sec}
              type="button"
              onClick={() => setSelectedSector(sec)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                selectedSector === sec
                  ? 'bg-slate-800 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {sec === 'all' ? 'All Sectors' : sec}
            </button>
          ))}
        </div>

        {error && (
          <div className="p-4 rounded-xl border border-red-900/60 bg-red-950/30 text-xs text-red-300">
            {error}
          </div>
        )}

        <div className="border border-slate-800 rounded-xl bg-[#0D121B] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-800 text-xs text-slate-400">
                  <th className="py-3.5 px-5 font-medium">Symbol</th>
                  <th className="py-3.5 px-4 font-medium">Sector</th>
                  <th className="py-3.5 px-4 font-medium text-right">Last Price</th>
                  <th className="py-3.5 px-4 font-medium text-right">1D Change</th>
                  <th className="py-3.5 px-4 font-medium text-right">2Y Return</th>
                  <th className="py-3.5 px-4 font-medium text-right">Ann. Vol</th>
                  <th className="py-3.5 px-4 font-medium text-right">52W Range</th>
                  <th className="py-3.5 px-4 font-medium">30D Trend</th>
                  <th className="py-3.5 px-5 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 text-sm">
                {loading ? (
                  Array.from({ length: 6 }).map((_, idx) => (
                    <tr key={idx}>
                      <td colSpan={9} className="py-4 px-5">
                        <div className="h-5 bg-slate-800/50 rounded animate-pulse" />
                      </td>
                    </tr>
                  ))
                ) : items.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-10 text-center text-slate-400 text-sm">
                      No matching synthetic equities found.
                    </td>
                  </tr>
                ) : (
                  items.map((stk) => {
                    const positive = stk.totalReturnPct >= 0;
                    return (
                      <tr key={stk.symbol} className="hover:bg-slate-900/60 transition-colors">
                        <td className="py-3.5 px-5">
                          <Link
                            to={`/stocks/${stk.symbol}`}
                            className="font-mono font-semibold text-white hover:text-emerald-400 block"
                          >
                            {stk.symbol}
                          </Link>
                          <span className="text-xs text-slate-500">{stk.name}</span>
                        </td>
                        <td className="py-3.5 px-4 text-xs text-slate-400">{stk.sector}</td>
                        <td className="py-3.5 px-4 text-right font-mono tabular-nums text-white">
                          {formatCurrency(stk.latestPrice)}
                        </td>
                        <td
                          className={`py-3.5 px-4 text-right font-mono tabular-nums text-xs ${
                            stk.dailyChangePct >= 0 ? 'text-emerald-400' : 'text-red-400'
                          }`}
                        >
                          {formatPct(stk.dailyChangePct)}
                        </td>
                        <td
                          className={`py-3.5 px-4 text-right font-mono tabular-nums font-medium ${
                            positive ? 'text-emerald-400' : 'text-red-400'
                          }`}
                        >
                          {formatPct(stk.totalReturnPct)}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs text-slate-400">
                          {formatPct(stk.annualizedVolatilityPct, 1, false)}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs text-slate-400 whitespace-nowrap">
                          {formatCurrency(stk.low52w, 0)} – {formatCurrency(stk.high52w, 0)}
                        </td>
                        <td className="py-3.5 px-4 w-28">
                          <div className="h-8 w-24">
                            <ResponsiveContainer width="100%" height="100%">
                              <LineChart data={stk.sparkline}>
                                <Line
                                  type="monotone"
                                  dataKey="close"
                                  stroke={positive ? '#10B981' : '#EF4444'}
                                  strokeWidth={1.5}
                                  dot={false}
                                />
                              </LineChart>
                            </ResponsiveContainer>
                          </div>
                        </td>
                        <td className="py-3.5 px-5 text-right">
                          <Link
                            to={`/stocks/${stk.symbol}`}
                            className="inline-flex items-center gap-1 text-xs font-medium text-emerald-400 hover:text-emerald-300 whitespace-nowrap"
                          >
                            <span>Analyze</span>
                            <ArrowUpRight className="w-3.5 h-3.5" />
                          </Link>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
