import React, { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Play } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { api, extractApiError } from '../lib/api';
import { formatCurrency, formatPct } from '../lib/format';

interface CandidateStock {
  symbol: string;
  name: string;
  sector: string;
  latestPrice: number;
  lotSize: number;
  expectedAnnualReturnPct: number;
  annualizedVolatilityPct: number;
}

interface KnapsackResponse {
  budget: number;
  totalAllocated: number;
  remainingBudget: number;
  totalExpectedProfit: number;
  expectedReturnPct: number;
  equalWeightAllocated: number;
  equalWeightExpectedProfit: number;
  equalWeightReturnPct: number;
  outperformancePct: number;
  budgetGranularity: number;
  selectedAssets: Array<{
    symbol: string;
    name: string;
    cost: number;
    expectedReturnPct: number;
    expectedProfit: number;
    weightPct: number;
  }>;
  assumptions: string[];
}

const PIE_COLORS = ['#10B981', '#38BDF8', '#F59E0B', '#A78BFA', '#F472B6', '#14B8A6', '#60A5FA'];

export function PortfolioOptimizerPage() {
  const [stocks, setStocks] = useState<CandidateStock[]>([]);
  const [selectedSymbols, setSelectedSymbols] = useState<string[]>([
    'AURA',
    'STRX',
    'QNTM',
    'VLTG',
    'MRDN',
    'HLIX',
    'SOLR',
    'KINT',
  ]);
  const [budget, setBudget] = useState<number>(25000);
  const [result, setResult] = useState<KnapsackResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .get('/stocks?limit=20&sortBy=performance_desc')
      .then((res) => setStocks(res.data.items || []))
      .catch(() => {});
  }, []);

  const runOptimization = async () => {
    if (selectedSymbols.length < 2) {
      setError('Please select at least 2 candidate stocks.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const { data } = await api.post<KnapsackResponse>('/optimizer/knapsack', {
        budget: Number(budget),
        symbols: selectedSymbols,
      });
      setResult(data);
    } catch (err) {
      setError(extractApiError(err, 'Portfolio optimization failed.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    runOptimization();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggleSymbol = (sym: string) => {
    setSelectedSymbols((prev) =>
      prev.includes(sym) ? prev.filter((s) => s !== sym) : [...prev, sym]
    );
  };

  const comparisonBars = result
    ? [
        {
          name: '0/1 Knapsack DP',
          expectedReturnPct: Number(result.expectedReturnPct.toFixed(2)),
          expectedProfit: Number(result.totalExpectedProfit.toFixed(2)),
        },
        {
          name: 'Equal-Weight Baseline',
          expectedReturnPct: Number(result.equalWeightReturnPct.toFixed(2)),
          expectedProfit: Number(result.equalWeightExpectedProfit.toFixed(2)),
        },
      ]
    : [];

  return (
    <AppShell>
      <div className="space-y-6">
        <div>
          <h2 className="text-xl font-bold text-white tracking-tight">
            0/1 Knapsack Portfolio Optimizer
          </h2>
          <p className="text-sm text-slate-400 mt-1">
            Dynamic programming asset selector executed in C++20 to maximize expected annual return
            under a discrete lot-cost budget constraint, benchmarked against equal-weight allocation.
          </p>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          {/* Candidate Universe Selection */}
          <div className="xl:col-span-5 p-6 rounded-xl border border-slate-800 bg-[#0D121B] space-y-5">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-2">
                Investment Budget ($)
              </label>
              <div className="flex items-center gap-3">
                <input
                  type="number"
                  min={2000}
                  max={500000}
                  step={1000}
                  value={budget}
                  onChange={(e) => setBudget(Number(e.target.value))}
                  className="flex-1 px-3.5 py-2.5 rounded-lg bg-[#080B10] border border-slate-800 text-sm font-mono text-white"
                />
                <button
                  type="button"
                  disabled={loading}
                  onClick={runOptimization}
                  className="px-4 py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>{loading ? 'Solving...' : 'Optimize'}</span>
                </button>
              </div>
              <input
                type="range"
                min={5000}
                max={80000}
                step={1000}
                value={Math.min(80000, budget)}
                onChange={(e) => setBudget(Number(e.target.value))}
                className="w-full mt-3 accent-emerald-500"
              />
            </div>

            {error && <p className="text-xs text-red-400">{error}</p>}

            <div>
              <div className="flex items-center justify-between mb-2">
                <p className="text-xs font-medium text-slate-300">
                  Candidate Equities ({selectedSymbols.length} selected)
                </p>
                <button
                  type="button"
                  onClick={() => setSelectedSymbols(stocks.map((s) => s.symbol))}
                  className="text-xs text-emerald-400 hover:text-emerald-300"
                >
                  Select All
                </button>
              </div>

              <div className="divide-y divide-slate-800/70 max-h-[380px] overflow-y-auto border border-slate-800 rounded-lg bg-[#080B10]">
                {stocks.map((s) => {
                  const checked = selectedSymbols.includes(s.symbol);
                  const lotCost = s.latestPrice * s.lotSize;
                  return (
                    <label
                      key={s.symbol}
                      className="flex items-center justify-between gap-3 px-3.5 py-2.5 cursor-pointer hover:bg-slate-900/60"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleSymbol(s.symbol)}
                          className="accent-emerald-500 rounded"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-mono font-semibold text-white">
                            {s.symbol}{' '}
                            <span className="font-sans font-normal text-slate-400">{s.name}</span>
                          </p>
                          <p className="text-xs text-slate-500">
                            Lot ({s.lotSize} sh):{' '}
                            <span className="font-mono text-slate-300">
                              {formatCurrency(lotCost, 0)}
                            </span>
                          </p>
                        </div>
                      </div>
                      <span className="text-xs font-mono tabular-nums text-emerald-400 shrink-0">
                        {formatPct(s.expectedAnnualReturnPct)}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Results Column */}
          <div className="xl:col-span-7 space-y-6">
            {result && (
              <>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                  <div className="p-4 rounded-xl border border-slate-800 bg-[#0D121B]">
                    <p className="text-xs text-slate-400">Capital Allocated</p>
                    <p className="text-lg font-bold font-mono tabular-nums text-white mt-1">
                      {formatCurrency(result.totalAllocated, 0)}
                    </p>
                    <p className="text-xs text-slate-500 font-mono mt-1">
                      {((result.totalAllocated / result.budget) * 100).toFixed(1)}% deployed
                    </p>
                  </div>
                  <div className="p-4 rounded-xl border border-slate-800 bg-[#0D121B]">
                    <p className="text-xs text-slate-400">Remaining Budget</p>
                    <p className="text-lg font-bold font-mono tabular-nums text-slate-200 mt-1">
                      {formatCurrency(result.remainingBudget, 0)}
                    </p>
                    <p className="text-xs text-slate-500 mt-1">Unallocated cash</p>
                  </div>
                  <div className="p-4 rounded-xl border border-slate-800 bg-[#0D121B]">
                    <p className="text-xs text-slate-400">Knapsack Exp. Return</p>
                    <p className="text-lg font-bold font-mono tabular-nums text-emerald-400 mt-1">
                      {formatPct(result.expectedReturnPct)}
                    </p>
                    <p className="text-xs text-slate-400 font-mono mt-1">
                      +{formatCurrency(result.totalExpectedProfit, 0)}/yr
                    </p>
                  </div>
                  <div className="p-4 rounded-xl border border-slate-800 bg-[#0D121B]">
                    <p className="text-xs text-slate-400">vs. Equal Weight</p>
                    <p
                      className={`text-lg font-bold font-mono tabular-nums mt-1 ${
                        result.outperformancePct >= 0 ? 'text-emerald-400' : 'text-red-400'
                      }`}
                    >
                      {formatPct(result.outperformancePct)}
                    </p>
                    <p className="text-xs text-slate-500 font-mono mt-1">
                      EW: {formatPct(result.equalWeightReturnPct)}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {/* Allocation Pie */}
                  <div className="p-5 rounded-xl border border-slate-800 bg-[#0D121B]">
                    <h3 className="text-sm font-semibold text-white mb-3">Optimal Lot Allocation</h3>
                    <div className="h-52 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={result.selectedAssets}
                            dataKey="cost"
                            nameKey="symbol"
                            cx="50%"
                            cy="50%"
                            innerRadius={45}
                            outerRadius={76}
                            paddingAngle={2}
                          >
                            {result.selectedAssets.map((a, idx) => (
                              <Cell key={a.symbol} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                            ))}
                          </Pie>
                          <Tooltip
                            contentStyle={{
                              backgroundColor: '#0B0F17',
                              borderColor: '#1E293B',
                              borderRadius: '8px',
                              fontSize: '12px',
                            }}
                            formatter={(v: unknown) => formatCurrency(Number(v))}
                          />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                  </div>

                  {/* Benchmark Comparison Bar Chart */}
                  <div className="p-5 rounded-xl border border-slate-800 bg-[#0D121B]">
                    <h3 className="text-sm font-semibold text-white mb-3">
                      Knapsack vs. Equal-Weight Return (%)
                    </h3>
                    <div className="h-52 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={comparisonBars}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                          <XAxis dataKey="name" tick={{ fill: '#94A3B8', fontSize: 11 }} />
                          <YAxis
                            tick={{ fill: '#64748B', fontSize: 11 }}
                            tickFormatter={(v: number) => `${v}%`}
                            width={42}
                          />
                          <Tooltip
                            contentStyle={{
                              backgroundColor: '#0B0F17',
                              borderColor: '#1E293B',
                              borderRadius: '8px',
                              fontSize: '12px',
                            }}
                            formatter={(v: unknown) => [`${v}%`, 'Expected Return']}
                          />
                          <Bar dataKey="expectedReturnPct" radius={[4, 4, 0, 0]}>
                            <Cell fill="#10B981" />
                            <Cell fill="#38BDF8" />
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                </div>

                {/* Selected Stocks Table */}
                <div className="p-5 rounded-xl border border-slate-800 bg-[#0D121B]">
                  <h3 className="text-sm font-semibold text-white mb-3">
                    Selected Portfolio Lots ({result.selectedAssets.length})
                  </h3>
                  {result.selectedAssets.length === 0 ? (
                    <p className="text-xs text-slate-400">
                      Budget is too small to purchase any single discrete lot. Increase budget above
                      the smallest lot cost.
                    </p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="border-b border-slate-800 text-slate-400">
                            <th className="py-2 pr-4 font-medium">Symbol</th>
                            <th className="py-2 px-3 font-medium text-right">Lot Cost</th>
                            <th className="py-2 px-3 font-medium text-right">Weight</th>
                            <th className="py-2 px-3 font-medium text-right">Exp. Annual %</th>
                            <th className="py-2 pl-3 font-medium text-right">Exp. Profit ($)</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800/70">
                          {result.selectedAssets.map((a) => (
                            <tr key={a.symbol}>
                              <td className="py-2.5 pr-4 font-mono font-semibold text-white">
                                {a.symbol}{' '}
                                <span className="font-sans font-normal text-slate-400 ml-1">
                                  {a.name}
                                </span>
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-200">
                                {formatCurrency(a.cost)}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-300">
                                {a.weightPct.toFixed(1)}%
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono tabular-nums text-emerald-400">
                                {formatPct(a.expectedReturnPct)}
                              </td>
                              <td className="py-2.5 pl-3 text-right font-mono tabular-nums text-emerald-400">
                                +{formatCurrency(a.expectedProfit)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                {/* Model Assumptions & Limitations */}
                <div className="p-5 rounded-xl border border-slate-800 bg-[#0D121B]">
                  <h3 className="text-sm font-semibold text-white mb-2">
                    Model Assumptions & Known Limitations
                  </h3>
                  <ul className="space-y-1.5 text-xs text-slate-400 list-disc pl-4 leading-relaxed">
                    {result.assumptions.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
