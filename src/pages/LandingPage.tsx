import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ArrowUpRight, Briefcase } from 'lucide-react';
import { api } from '../lib/api';
import { formatCurrency, formatPct } from '../lib/format';
import { useAuth } from '../context/AuthContext';

interface MarketStockRow {
  symbol: string;
  name: string;
  sector: string;
  latestPrice: number;
  dailyChangePct: number;
  totalReturnPct: number;
  annualizedVolatilityPct: number;
}

const CAPABILITIES = [
  {
    index: '01.',
    title: 'Causal Strategy Backtesting',
    summary:
      'Polymorphic C++20 strategy engine implementing Moving Average Crossover, Mean Reversion Z-Score, and Buy & Hold benchmarks with next-bar open execution and transaction fees.',
    link: '/backtesting',
    cta: 'Open Backtester',
  },
  {
    index: '02.',
    title: 'Segment Tree & Dynamic Programming Lab',
    summary:
      'O(log n) range sum, min, max, and point updates on historical price windows alongside all five Stock Buy/Sell DP variants and O(n log n) Longest Increasing Subsequence.',
    link: '/stocks/AURA',
    cta: 'Inspect AURA Lab',
  },
  {
    index: '03.',
    title: 'Correlation Graph & Kruskal MST',
    summary:
      'Builds Pearson return correlation networks transformed into Mantegna ultrametric distances for BFS, DFS, Disjoint Set Union components, Dijkstra shortest paths, and MST clustering.',
    link: '/network',
    cta: 'Explore Network',
  },
  {
    index: '04.',
    title: 'Discrete 0/1 Knapsack Optimizer',
    summary:
      'Optimizes multi-asset capital lot allocation under strict budget constraints using dynamic programming and benchmarks expected return directly against equal-weight allocation.',
    link: '/optimizer',
    cta: 'Optimize Portfolio',
  },
];

export function LandingPage() {
  const { user } = useAuth();
  const [stocks, setStocks] = useState<MarketStockRow[]>([]);
  const [heroImgError, setHeroImgError] = useState(false);

  useEffect(() => {
    api
      .get('/stocks?limit=6&sortBy=performance_desc')
      .then((res) => setStocks(res.data.items || []))
      .catch(() => {});
  }, []);

  return (
    <div className="min-h-screen bg-[#080B10] text-slate-100 flex flex-col">
      {/* 3-Zone Top Bar Contract */}
      <header className="border-b border-slate-800/80 bg-[#080B10]/95 sticky top-0 z-30">
        <div className="max-w-[1360px] mx-auto px-6 lg:px-10 h-16 flex items-center justify-between gap-8">
          <Link
            to="/"
            className="text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0 flex items-center gap-2.5"
          >
            <Briefcase className="w-5 h-5 text-emerald-400" />
            <span>AlgoTrade</span>
          </Link>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-400">
            <a href="#capabilities" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              Algorithms
            </a>
            <a href="#markets" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              Markets
            </a>
            <Link to="/backtesting" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              Backtesting
            </Link>
            <Link to="/network" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              Network
            </Link>
            <Link to="/optimizer" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              Optimizer
            </Link>
          </nav>

          <div className="shrink-0">
            <Link
              to={user ? '/dashboard' : '/auth'}
              className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              {user ? 'Open Terminal' : 'Sign In'}
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Split Section */}
      <section className="max-w-[1360px] mx-auto w-full px-6 lg:px-10 pt-14 pb-12 lg:pt-20 lg:pb-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center">
            <p className="text-xs font-medium text-emerald-400 tracking-wide mb-4">
              C++20 Algorithmic Engine · PostgreSQL Persistence · Synthetic Market Simulation
            </p>
            <h1 className="text-4xl lg:text-[3.25rem] font-bold tracking-tight text-white leading-[1.1] [text-wrap:balance] mb-6">
              Quantitative backtesting and portfolio optimization built on real algorithms.
            </h1>
            <p className="text-base text-slate-400 leading-relaxed max-w-xl mb-8">
              Test causal trading strategies, query historical price intervals with segment trees,
              analyze equity correlation networks with Kruskal MST and Dijkstra paths, and optimize
              discrete capital allocations with 0/1 knapsack dynamic programming.
            </p>
            <div className="flex flex-wrap items-center gap-4">
              <Link
                to="/dashboard"
                className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-sm font-semibold transition-colors whitespace-nowrap"
              >
                <span>Launch Workspace</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to="/auth"
                className="inline-flex items-center gap-2 px-5 py-3 rounded-lg border border-slate-700 hover:border-slate-500 text-slate-200 text-sm font-medium transition-colors whitespace-nowrap"
              >
                <span>Create Analyst Account</span>
              </Link>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="relative w-full h-full min-h-[300px] lg:min-h-[400px] rounded-xl overflow-hidden border border-slate-800 bg-[#0F141D]">
              {!heroImgError ? (
                <img
                  src="/src/assets/images/hero_quant_terminal_1796357052243.jpg"
                  alt="Modern institutional quantitative trading headquarters at dusk"
                  referrerPolicy="no-referrer"
                  onError={() => setHeroImgError(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full bg-gradient-to-br from-slate-900 via-[#0F141D] to-slate-950 flex items-center justify-center p-8">
                  <span className="font-mono text-sm text-slate-400">
                    AlgoTrade Quantitative Analytics Environment
                  </span>
                </div>
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-[#080B10]/90 via-[#080B10]/25 to-transparent flex flex-col justify-end p-6">
                <p className="text-xs text-slate-300 font-medium">
                  12 synthetic multi-sector equities · 504 trading sessions · Zero look-ahead bias
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Full-Width 4-Column Quantitative Proof Strip Below Hero */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-slate-800/70 border border-slate-800/80 rounded-xl overflow-hidden mt-12">
          <div className="bg-[#0D121B] p-6">
            <p className="text-xs text-slate-400 mb-1.5">Execution Engine</p>
            <p className="text-xl font-semibold text-white font-mono tabular-nums">C++20 STL</p>
            <p className="text-xs text-slate-500 mt-1">Native compiled binary bridge</p>
          </div>
          <div className="bg-[#0D121B] p-6">
            <p className="text-xs text-slate-400 mb-1.5">Data Structures</p>
            <p className="text-xl font-semibold text-white font-mono tabular-nums">12 Algorithms</p>
            <p className="text-xs text-slate-500 mt-1">SegTree · DSU · MST · DP · LIS</p>
          </div>
          <div className="bg-[#0D121B] p-6">
            <p className="text-xs text-slate-400 mb-1.5">Synthetic Universe</p>
            <p className="text-xl font-semibold text-white font-mono tabular-nums">6,048 Bars</p>
            <p className="text-xs text-slate-500 mt-1">12 stocks × 504 daily OHLCV rows</p>
          </div>
          <div className="bg-[#0D121B] p-6">
            <p className="text-xs text-slate-400 mb-1.5">Persistence Layer</p>
            <p className="text-xl font-semibold text-white font-mono tabular-nums">PostgreSQL</p>
            <p className="text-xs text-slate-500 mt-1">Portfolios, trades & backtest runs</p>
          </div>
        </div>
      </section>

      {/* Capabilities Section */}
      <section id="capabilities" className="max-w-[1360px] mx-auto w-full px-6 lg:px-10 py-14 border-t border-slate-800/80">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
          <div>
            <p className="text-xs text-slate-400 mb-2">Core Quantitative Modules</p>
            <h2 className="text-2xl lg:text-3xl font-bold text-white tracking-tight">
              Algorithms connected directly to live analytics workflows
            </h2>
          </div>
          <p className="text-sm text-slate-400 max-w-md">
            Every DSA implementation executes inside the C++20 engine and feeds interactive charts
            and PostgreSQL-backed research ledgers.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {CAPABILITIES.map((cap) => (
            <div
              key={cap.index}
              className="p-6 lg:p-7 rounded-xl border border-slate-800 bg-[#0D121B] flex flex-col justify-between gap-6"
            >
              <div>
                <p className="text-xs font-mono text-emerald-400 mb-2">{cap.index}</p>
                <h3 className="text-lg font-semibold text-white mb-2.5">{cap.title}</h3>
                <p className="text-sm text-slate-400 leading-relaxed">{cap.summary}</p>
              </div>
              <div>
                <Link
                  to={cap.link}
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-emerald-400 hover:text-emerald-300 transition-colors"
                >
                  <span>{cap.cta}</span>
                  <ArrowUpRight className="w-4 h-4" />
                </Link>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Synthetic Market Snapshot */}
      <section id="markets" className="max-w-[1360px] mx-auto w-full px-6 lg:px-10 py-14 border-t border-slate-800/80">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
          <div>
            <p className="text-xs text-slate-400 mb-1.5">Synthetic Market Snapshot · Non-Live Data</p>
            <h2 className="text-2xl font-bold text-white tracking-tight">
              Top-performing synthetic equities
            </h2>
          </div>
          <Link
            to="/stocks"
            className="text-sm font-medium text-emerald-400 hover:text-emerald-300 inline-flex items-center gap-1 whitespace-nowrap"
          >
            <span>Explore all 12 symbols</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        <div className="border border-slate-800 rounded-xl overflow-hidden bg-[#0D121B]">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-800 text-xs text-slate-400">
                  <th className="py-3.5 px-5 font-medium">Symbol</th>
                  <th className="py-3.5 px-5 font-medium">Company</th>
                  <th className="py-3.5 px-5 font-medium">Sector</th>
                  <th className="py-3.5 px-5 font-medium text-right">Last Price</th>
                  <th className="py-3.5 px-5 font-medium text-right">1D Return</th>
                  <th className="py-3.5 px-5 font-medium text-right">2Y Total Return</th>
                  <th className="py-3.5 px-5 font-medium text-right">Ann. Volatility</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 text-sm">
                {stocks.map((s) => (
                  <tr key={s.symbol} className="hover:bg-slate-900/60 transition-colors">
                    <td className="py-3.5 px-5 font-mono font-semibold text-white">
                      <Link to={`/stocks/${s.symbol}`} className="hover:text-emerald-400">
                        {s.symbol}
                      </Link>
                    </td>
                    <td className="py-3.5 px-5 text-slate-300">{s.name}</td>
                    <td className="py-3.5 px-5 text-slate-400 text-xs">{s.sector}</td>
                    <td className="py-3.5 px-5 text-right font-mono tabular-nums text-slate-100">
                      {formatCurrency(s.latestPrice)}
                    </td>
                    <td
                      className={`py-3.5 px-5 text-right font-mono tabular-nums ${
                        s.dailyChangePct >= 0 ? 'text-emerald-400' : 'text-red-400'
                      }`}
                    >
                      {formatPct(s.dailyChangePct)}
                    </td>
                    <td
                      className={`py-3.5 px-5 text-right font-mono tabular-nums font-medium ${
                        s.totalReturnPct >= 0 ? 'text-emerald-400' : 'text-red-400'
                      }`}
                    >
                      {formatPct(s.totalReturnPct)}
                    </td>
                    <td className="py-3.5 px-5 text-right font-mono tabular-nums text-slate-400">
                      {formatPct(s.annualizedVolatilityPct, 1, false)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Quiet Footer */}
      <footer className="mt-auto border-t border-slate-800/80 py-8 px-6 lg:px-10">
        <div className="max-w-[1360px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <p>
            AlgoTrade · Algorithmic Trading & Portfolio Backtesting Platform. All prices are
            synthetic simulations for educational and quantitative engineering evaluation only.
          </p>
          <div className="flex items-center gap-6">
            <Link to="/dashboard" className="hover:text-slate-300 transition-colors">
              Dashboard
            </Link>
            <Link to="/stocks" className="hover:text-slate-300 transition-colors">
              Stocks
            </Link>
            <Link to="/backtesting" className="hover:text-slate-300 transition-colors">
              Backtesting
            </Link>
            <Link to="/auth" className="hover:text-slate-300 transition-colors">
              Sign In
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
