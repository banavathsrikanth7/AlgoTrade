import React, { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  Area,
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceDot,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowLeft, Play, Search } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { api, extractApiError } from '../lib/api';
import { formatCompactNumber, formatCurrency, formatPct } from '../lib/format';

interface EnrichedPriceBar {
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  sma10: number | null;
  sma30: number | null;
}

interface StockDetailPayload {
  symbol: string;
  name: string;
  sector: string;
  description: string;
  marketCapBillions: number;
  latestPrice: number;
  dailyChangePct: number;
  totalReturnPct: number;
  annualizedVolatilityPct: number;
  high52w: number;
  low52w: number;
  availableStartDate: string;
  availableEndDate: string;
  prices: EnrichedPriceBar[];
}

interface SegmentQueryResponse {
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
}

interface BinarySearchResponse {
  targetDate: string;
  exactMatch: boolean;
  index: number;
  point: EnrichedPriceBar | null;
}

interface DpAnalysisResponse {
  windowDays: number;
  startDate: string;
  endDate: string;
  oneTransaction: {
    maxProfit: number;
    transactions: Array<{ buyDate: string; sellDate: string; buyPrice: number; sellPrice: number; profit: number }>;
  };
  unlimitedTransactions: {
    maxProfit: number;
    transactions: Array<{ buyDate: string; sellDate: string; profit: number }>;
  };
  atMostKTransactions: {
    maxProfit: number;
    transactions: Array<{ buyDate: string; sellDate: string; buyPrice: number; sellPrice: number; profit: number }>;
  };
  k: number;
  withTransactionFee: { fee: number; maxProfit: number };
  withCooldown: { maxProfit: number };
  longestIncreasingSubsequence: {
    length: number;
    sequence: Array<{ index: number; date: string; price: number }>;
  };
}

export function StockDetailsPage() {
  const { symbol = 'AURA' } = useParams();
  const [stock, setStock] = useState<StockDetailPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [rangeDays, setRangeDays] = useState<number>(252);
  const [showLis, setShowLis] = useState(false);

  // Binary Search state
  const [searchDate, setSearchDate] = useState('2026-06-15');
  const [bsResult, setBsResult] = useState<BinarySearchResponse | null>(null);

  // Segment Tree state
  const [segLeft, setSegLeft] = useState(250);
  const [segRight, setSegRight] = useState(400);
  const [pointUpdateIdx, setPointUpdateIdx] = useState('');
  const [pointUpdateVal, setPointUpdateVal] = useState('');
  const [segResult, setSegResult] = useState<SegmentQueryResponse | null>(null);
  const [segError, setSegError] = useState<string | null>(null);

  // DP state
  const [dpK, setDpK] = useState(3);
  const [dpFee, setDpFee] = useState(2.5);
  const [dpResult, setDpResult] = useState<DpAnalysisResponse | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    api
      .get<StockDetailPayload>(`/stocks/${symbol}`)
      .then((res) => {
        if (!active) return;
        setStock(res.data);
        const total = res.data.prices.length;
        setSegLeft(Math.max(0, total - 120));
        setSegRight(total - 1);
        setSearchDate(res.data.prices[Math.floor(total * 0.6)]?.date || '2026-06-15');
      })
      .catch((err) => {
        if (!active) return;
        setError(extractApiError(err, 'Unable to load stock details.'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [symbol]);

  useEffect(() => {
    if (!stock) return;
    api
      .get<DpAnalysisResponse>(`/stocks/${stock.symbol}/dp-analysis`, {
        params: { k: dpK, fee: dpFee, days: rangeDays },
      })
      .then((res) => setDpResult(res.data))
      .catch(() => {});
  }, [stock, dpK, dpFee, rangeDays]);

  useEffect(() => {
    if (!stock) return;
    const total = stock.prices.length;
    const l = Math.max(0, total - 120);
    const r = total - 1;
    api
      .post<SegmentQueryResponse>(`/stocks/${stock.symbol}/segment-query`, {
        left: l,
        right: r,
      })
      .then((res) => setSegResult(res.data))
      .catch(() => {});
  }, [stock]);

  const displayedPrices = useMemo(() => {
    if (!stock) return [];
    return stock.prices.slice(-rangeDays);
  }, [stock, rangeDays]);

  const lisDateSet = useMemo(() => {
    if (!dpResult) return new Set<string>();
    return new Set(dpResult.longestIncreasingSubsequence.sequence.map((p) => p.date));
  }, [dpResult]);

  const handleBinarySearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stock) return;
    try {
      const { data } = await api.get<BinarySearchResponse>(
        `/stocks/${stock.symbol}/binary-search`,
        { params: { date: searchDate } }
      );
      setBsResult(data);
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  const handleSegmentQuery = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stock) return;
    setSegError(null);
    try {
      const payload: {
        left: number;
        right: number;
        pointUpdate?: { index: number; value: number };
      } = { left: Number(segLeft), right: Number(segRight) };

      if (pointUpdateIdx !== '' && pointUpdateVal !== '') {
        payload.pointUpdate = {
          index: Number(pointUpdateIdx),
          value: Number(pointUpdateVal),
        };
      }
      const { data } = await api.post<SegmentQueryResponse>(
        `/stocks/${stock.symbol}/segment-query`,
        payload
      );
      setSegResult(data);
    } catch (err) {
      setSegError(extractApiError(err, 'Invalid segment tree range.'));
    }
  };

  return (
    <AppShell>
      {loading ? (
        <div className="space-y-6">
          <div className="h-24 rounded-xl border border-slate-800 bg-[#0D121B] animate-pulse" />
          <div className="h-96 rounded-xl border border-slate-800 bg-[#0D121B] animate-pulse" />
        </div>
      ) : error || !stock ? (
        <div className="p-6 rounded-xl border border-red-900/60 bg-red-950/30 text-sm text-red-300">
          {error || 'Stock not found.'}
        </div>
      ) : (
        <div className="space-y-6">
          {/* Header Row */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <Link
                to="/stocks"
                className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-white mb-2"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back to Stock Explorer</span>
              </Link>
              <div className="flex flex-wrap items-baseline gap-3">
                <h2 className="text-2xl font-bold font-mono text-white">{stock.symbol}</h2>
                <span className="text-base text-slate-300 font-medium">{stock.name}</span>
                <span className="text-xs text-slate-500">
                  {stock.sector} · Synthetic Dataset · Mkt Cap ${stock.marketCapBillions}B
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-1 max-w-2xl">{stock.description}</p>
            </div>

            <div className="flex items-center gap-6 shrink-0">
              <div className="text-right">
                <p className="text-2xl font-bold font-mono tabular-nums text-white">
                  {formatCurrency(stock.latestPrice)}
                </p>
                <p
                  className={`text-xs font-mono tabular-nums ${
                    stock.dailyChangePct >= 0 ? 'text-emerald-400' : 'text-red-400'
                  }`}
                >
                  {formatPct(stock.dailyChangePct)} 1D · {formatPct(stock.totalReturnPct)} 2Y
                </p>
              </div>
              <Link
                to={`/backtesting?symbol=${stock.symbol}`}
                className="px-4 py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs whitespace-nowrap"
              >
                Backtest {stock.symbol}
              </Link>
            </div>
          </div>

          {/* Interactive Price + SMA + LIS Chart */}
          <div className="p-6 rounded-xl border border-slate-800 bg-[#0D121B]">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
              <div>
                <h3 className="text-base font-semibold text-white">
                  Historical Closing Price & Sliding Window SMAs
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  SMA(10) amber · SMA(30) sky blue · Toggle C++20 O(n log n) LIS trend nodes
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowLis((v) => !v)}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium border transition-colors ${
                    showLis
                      ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-300'
                      : 'bg-[#080B10] border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {showLis ? 'Hide LIS Markers' : 'Overlay LIS Trend'}
                </button>
                <div className="flex items-center gap-1 p-1 rounded-lg bg-[#080B10] border border-slate-800">
                  {[63, 126, 252, 504].map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setRangeDays(d)}
                      className={`px-2.5 py-1 rounded text-xs font-mono transition-colors ${
                        rangeDays === d
                          ? 'bg-slate-800 text-white'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {d === 63 ? '3M' : d === 126 ? '6M' : d === 252 ? '1Y' : '2Y'}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="h-80 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={displayedPrices}>
                  <defs>
                    <linearGradient id="priceFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10B981" stopOpacity={0.22} />
                      <stop offset="95%" stopColor="#10B981" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                  <XAxis
                    dataKey="date"
                    tick={{ fill: '#64748B', fontSize: 11 }}
                    tickFormatter={(v: string) => v.slice(2)}
                    minTickGap={30}
                  />
                  <YAxis
                    yAxisId="price"
                    domain={['auto', 'auto']}
                    tick={{ fill: '#64748B', fontSize: 11 }}
                    tickFormatter={(v: number) => `$${v.toFixed(0)}`}
                    width={54}
                  />
                  <YAxis
                    yAxisId="vol"
                    orientation="right"
                    hide
                    domain={[0, (max: number) => max * 4.5]}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0B0F17',
                      borderColor: '#1E293B',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                    formatter={(val: unknown, name?: string | number) => {
                      const label = String(name ?? '');
                      if (label === 'volume') return [formatCompactNumber(Number(val)), 'Volume'];
                      return [formatCurrency(Number(val)), label.toUpperCase()];
                    }}
                  />
                  <Bar yAxisId="vol" dataKey="volume" fill="#1E293B" opacity={0.6} />
                  <Area
                    yAxisId="price"
                    type="monotone"
                    dataKey="close"
                    stroke="#10B981"
                    strokeWidth={2}
                    fill="url(#priceFill)"
                  />
                  <Line
                    yAxisId="price"
                    type="monotone"
                    dataKey="sma10"
                    stroke="#F59E0B"
                    strokeWidth={1.4}
                    dot={false}
                  />
                  <Line
                    yAxisId="price"
                    type="monotone"
                    dataKey="sma30"
                    stroke="#38BDF8"
                    strokeWidth={1.4}
                    dot={false}
                  />
                  {showLis &&
                    displayedPrices
                      .filter((p) => lisDateSet.has(p.date))
                      .map((p) => (
                        <ReferenceDot
                          key={p.date}
                          yAxisId="price"
                          x={p.date}
                          y={p.close}
                          r={3.5}
                          fill="#F59E0B"
                          stroke="#080B10"
                        />
                      ))}
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* C++20 Segment Tree & Binary Search Section */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Segment Tree Interactive Panel */}
            <div className="lg:col-span-7 p-6 rounded-xl border border-slate-800 bg-[#0D121B]">
              <h3 className="text-base font-semibold text-white mb-1">
                C++20 Segment Tree Range Query & Point Update
              </h3>
              <p className="text-xs text-slate-400 mb-5">
                Query sum, minimum, maximum, and average across any index range [L, R] in O(log n)
                time, with optional what-if point price update.
              </p>

              <form onSubmit={handleSegmentQuery} className="grid grid-cols-2 sm:grid-cols-5 gap-3 mb-5">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Left Index</label>
                  <input
                    type="number"
                    min={0}
                    max={stock.prices.length - 1}
                    value={segLeft}
                    onChange={(e) => setSegLeft(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg bg-[#080B10] border border-slate-800 text-xs font-mono text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Right Index</label>
                  <input
                    type="number"
                    min={0}
                    max={stock.prices.length - 1}
                    value={segRight}
                    onChange={(e) => setSegRight(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg bg-[#080B10] border border-slate-800 text-xs font-mono text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Update Idx (opt)</label>
                  <input
                    type="number"
                    min={0}
                    max={stock.prices.length - 1}
                    placeholder="e.g. 400"
                    value={pointUpdateIdx}
                    onChange={(e) => setPointUpdateIdx(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-[#080B10] border border-slate-800 text-xs font-mono text-white placeholder-slate-600"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">New Price (opt)</label>
                  <input
                    type="number"
                    step="0.01"
                    min={1}
                    placeholder="e.g. 250"
                    value={pointUpdateVal}
                    onChange={(e) => setPointUpdateVal(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-[#080B10] border border-slate-800 text-xs font-mono text-white placeholder-slate-600"
                  />
                </div>
                <div className="flex items-end">
                  <button
                    type="submit"
                    className="w-full py-2 px-3 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs inline-flex items-center justify-center gap-1.5"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>Query</span>
                  </button>
                </div>
              </form>

              {segError && <p className="text-xs text-red-400 mb-3">{segError}</p>}

              {segResult && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-4 border-t border-slate-800/80">
                  <div>
                    <p className="text-xs text-slate-500">Range Min</p>
                    <p className="text-base font-mono font-semibold text-red-400 tabular-nums mt-0.5">
                      {formatCurrency(segResult.rangeMin)}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Range Max</p>
                    <p className="text-base font-mono font-semibold text-emerald-400 tabular-nums mt-0.5">
                      {formatCurrency(segResult.rangeMax)}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Range Average</p>
                    <p className="text-base font-mono font-semibold text-white tabular-nums mt-0.5">
                      {formatCurrency(segResult.rangeAverage)}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Range Sum ({segResult.count} bars)</p>
                    <p className="text-base font-mono font-semibold text-slate-200 tabular-nums mt-0.5">
                      {formatCurrency(segResult.rangeSum, 0)}
                    </p>
                  </div>
                  <p className="col-span-2 sm:col-span-4 text-xs text-slate-500 font-mono">
                    Window: {segResult.startDate} to {segResult.endDate} · Prefix Sum Baseline:{' '}
                    {formatCurrency(segResult.prefixSumBaseline, 2)}
                    {segResult.pointUpdateApplied ? ' · Point update applied in tree' : ''}
                  </p>
                </div>
              )}
            </div>

            {/* Binary Search Panel */}
            <div className="lg:col-span-5 p-6 rounded-xl border border-slate-800 bg-[#0D121B]">
              <h3 className="text-base font-semibold text-white mb-1">
                O(log n) Binary Search Date Lookup
              </h3>
              <p className="text-xs text-slate-400 mb-5">
                Locate exact or nearest prior trading session across {stock.prices.length} sorted
                OHLCV bars ({stock.availableStartDate} – {stock.availableEndDate}).
              </p>

              <form onSubmit={handleBinarySearch} className="flex gap-2 mb-5">
                <input
                  type="date"
                  value={searchDate}
                  min={stock.availableStartDate}
                  max={stock.availableEndDate}
                  onChange={(e) => setSearchDate(e.target.value)}
                  className="flex-1 px-3 py-2 rounded-lg bg-[#080B10] border border-slate-800 text-xs font-mono text-white"
                />
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Search className="w-3.5 h-3.5" />
                  <span>Find</span>
                </button>
              </form>

              {bsResult && bsResult.point ? (
                <div className="space-y-2 pt-4 border-t border-slate-800/80 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-400">Match Type</span>
                    <span className="font-mono text-emerald-400">
                      {bsResult.exactMatch ? 'Exact Date Match' : 'Prior Trading Session'} (idx{' '}
                      {bsResult.index})
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Trading Date</span>
                    <span className="font-mono text-white">{bsResult.point.date}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Open / Close</span>
                    <span className="font-mono text-white">
                      {formatCurrency(bsResult.point.open)} / {formatCurrency(bsResult.point.close)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Day Range (Low – High)</span>
                    <span className="font-mono text-slate-300">
                      {formatCurrency(bsResult.point.low)} – {formatCurrency(bsResult.point.high)}
                    </span>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-slate-500">
                  Pick any calendar date (including weekends) to execute C++20 binary search.
                </p>
              )}
            </div>
          </div>

          {/* C++20 Dynamic Programming Lab */}
          {dpResult && (
            <div className="p-6 rounded-xl border border-slate-800 bg-[#0D121B] space-y-5">
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
                <div>
                  <h3 className="text-base font-semibold text-white">
                    C++20 Dynamic Programming Profit & Trend Analyzer
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Theoretical hindsight profit upper bounds per 1 share ({dpResult.startDate} to{' '}
                    {dpResult.endDate}) + O(n log n) Longest Increasing Subsequence.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-4 text-xs">
                  <label className="flex items-center gap-2 text-slate-300">
                    <span>Max K Trades:</span>
                    <input
                      type="number"
                      min={1}
                      max={15}
                      value={dpK}
                      onChange={(e) => setDpK(Math.max(1, Number(e.target.value)))}
                      className="w-16 px-2.5 py-1.5 rounded bg-[#080B10] border border-slate-800 font-mono text-white"
                    />
                  </label>
                  <label className="flex items-center gap-2 text-slate-300">
                    <span>Tx Fee ($):</span>
                    <input
                      type="number"
                      min={0}
                      max={50}
                      step="0.5"
                      value={dpFee}
                      onChange={(e) => setDpFee(Math.max(0, Number(e.target.value)))}
                      className="w-20 px-2.5 py-1.5 rounded bg-[#080B10] border border-slate-800 font-mono text-white"
                    />
                  </label>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <div className="p-4 rounded-lg bg-[#080B10] border border-slate-800/80">
                  <p className="text-xs text-slate-400">1. Single Transaction (O(n))</p>
                  <p className="text-xl font-bold font-mono text-emerald-400 tabular-nums mt-1">
                    {formatCurrency(dpResult.oneTransaction.maxProfit)}
                  </p>
                  {dpResult.oneTransaction.transactions[0] && (
                    <p className="text-xs text-slate-500 mt-1 font-mono">
                      Buy {dpResult.oneTransaction.transactions[0].buyDate} → Sell{' '}
                      {dpResult.oneTransaction.transactions[0].sellDate}
                    </p>
                  )}
                </div>

                <div className="p-4 rounded-lg bg-[#080B10] border border-slate-800/80">
                  <p className="text-xs text-slate-400">2. Unlimited Transactions (O(n))</p>
                  <p className="text-xl font-bold font-mono text-emerald-400 tabular-nums mt-1">
                    {formatCurrency(dpResult.unlimitedTransactions.maxProfit)}
                  </p>
                  <p className="text-xs text-slate-500 mt-1 font-mono">
                    {dpResult.unlimitedTransactions.transactions.length} optimal swing intervals
                  </p>
                </div>

                <div className="p-4 rounded-lg bg-[#080B10] border border-slate-800/80">
                  <p className="text-xs text-slate-400">3. At Most K={dpResult.k} Transactions</p>
                  <p className="text-xl font-bold font-mono text-emerald-400 tabular-nums mt-1">
                    {formatCurrency(dpResult.atMostKTransactions.maxProfit)}
                  </p>
                  <p className="text-xs text-slate-500 mt-1 font-mono">
                    {dpResult.atMostKTransactions.transactions.length} reconstructed trades
                  </p>
                </div>

                <div className="p-4 rounded-lg bg-[#080B10] border border-slate-800/80">
                  <p className="text-xs text-slate-400">
                    4. With Transaction Fee (${dpResult.withTransactionFee.fee})
                  </p>
                  <p className="text-xl font-bold font-mono text-white tabular-nums mt-1">
                    {formatCurrency(dpResult.withTransactionFee.maxProfit)}
                  </p>
                  <p className="text-xs text-slate-500 mt-1">State-machine DP net of fees</p>
                </div>

                <div className="p-4 rounded-lg bg-[#080B10] border border-slate-800/80">
                  <p className="text-xs text-slate-400">5. With 1-Day Cooldown Constraint</p>
                  <p className="text-xl font-bold font-mono text-white tabular-nums mt-1">
                    {formatCurrency(dpResult.withCooldown.maxProfit)}
                  </p>
                  <p className="text-xs text-slate-500 mt-1">Held / Sold / Rest DP transitions</p>
                </div>

                <div className="p-4 rounded-lg bg-[#080B10] border border-slate-800/80">
                  <p className="text-xs text-slate-400">
                    6. Longest Increasing Subsequence (O(n log n))
                  </p>
                  <p className="text-xl font-bold font-mono text-amber-400 tabular-nums mt-1">
                    {dpResult.longestIncreasingSubsequence.length} bars
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    Patience sorting · Click "Overlay LIS Trend" above
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </AppShell>
  );
}
