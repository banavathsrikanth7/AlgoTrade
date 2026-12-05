import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Download } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { useAuth } from '../context/AuthContext';
import { api, extractApiError } from '../lib/api';
import { formatCurrency, formatSignedCurrency, strategyLabel } from '../lib/format';

interface TradeRecord {
  id: number;
  symbol: string;
  side: string;
  tradeDate: string;
  price: number;
  quantity: number;
  fee: number;
  pnl: number;
  strategy: string;
  reason: string;
}

export function TradeHistoryPage() {
  const { user } = useAuth();
  const [trades, setTrades] = useState<TradeRecord[]>([]);
  const [symbol, setSymbol] = useState('');
  const [side, setSide] = useState('ALL');
  const [strategy, setStrategy] = useState('ALL');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) {
      setTrades([]);
      return;
    }
    let active = true;
    setLoading(true);
    api
      .get('/trades', {
        params: {
          symbol: symbol || undefined,
          side: side === 'ALL' ? undefined : side,
          strategy: strategy === 'ALL' ? undefined : strategy,
          page,
          limit: 30,
        },
      })
      .then((res) => {
        if (!active) return;
        setTrades(res.data.items || []);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(extractApiError(err, 'Failed to load trade history.'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user, symbol, side, strategy, page]);

  const totals = useMemo(() => {
    const realized = trades.reduce((acc, t) => acc + (t.side === 'SELL' ? t.pnl : 0), 0);
    const fees = trades.reduce((acc, t) => acc + t.fee, 0);
    const notional = trades.reduce((acc, t) => acc + t.price * t.quantity, 0);
    return { realized, fees, notional };
  }, [trades]);

  const exportCsv = () => {
    const header = 'Date,Symbol,Side,Strategy,Quantity,Price,Fee,RealizedPnL,Reason\n';
    const rows = trades
      .map(
        (t) =>
          `${t.tradeDate},${t.symbol},${t.side},${t.strategy},${t.quantity},${t.price},${t.fee},${t.pnl},"${t.reason.replace(/"/g, '""')}"`
      )
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'algotrade_simulated_trades.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-white tracking-tight">Simulated Trade History</h2>
            <p className="text-sm text-slate-400 mt-1">
              Full audit ledger of manual portfolio orders and backtest executions stored in
              PostgreSQL.
            </p>
          </div>
          {user && trades.length > 0 && (
            <button
              type="button"
              onClick={exportCsv}
              className="px-4 py-2 rounded-lg border border-slate-700 hover:border-slate-500 text-xs font-semibold text-slate-200 inline-flex items-center gap-2 whitespace-nowrap self-start sm:self-auto"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download CSV</span>
            </button>
          )}
        </div>

        {!user ? (
          <div className="p-8 rounded-xl border border-slate-800 bg-[#0D121B] text-center space-y-4">
            <p className="text-sm text-slate-300">
              Sign in to view and filter your persisted simulated trade history.
            </p>
            <Link
              to="/auth"
              className="inline-flex px-5 py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs"
            >
              Sign In or Register
            </Link>
          </div>
        ) : (
          <>
            {/* Summary Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="p-4 rounded-xl border border-slate-800 bg-[#0D121B]">
                <p className="text-xs text-slate-400">Visible Executed Notional</p>
                <p className="text-xl font-bold font-mono tabular-nums text-white mt-1">
                  {formatCurrency(totals.notional)}
                </p>
              </div>
              <div className="p-4 rounded-xl border border-slate-800 bg-[#0D121B]">
                <p className="text-xs text-slate-400">Realized Profit / Loss</p>
                <p
                  className={`text-xl font-bold font-mono tabular-nums mt-1 ${
                    totals.realized >= 0 ? 'text-emerald-400' : 'text-red-400'
                  }`}
                >
                  {formatSignedCurrency(totals.realized)}
                </p>
              </div>
              <div className="p-4 rounded-xl border border-slate-800 bg-[#0D121B]">
                <p className="text-xs text-slate-400">Total Simulated Fees</p>
                <p className="text-xl font-bold font-mono tabular-nums text-slate-200 mt-1">
                  {formatCurrency(totals.fees)}
                </p>
              </div>
            </div>

            {/* Filters */}
            <div className="flex flex-wrap items-center gap-3">
              <input
                type="text"
                value={symbol}
                onChange={(e) => {
                  setSymbol(e.target.value.toUpperCase());
                  setPage(1);
                }}
                placeholder="Symbol (e.g. AURA)"
                className="px-3.5 py-2 rounded-lg bg-[#0D121B] border border-slate-800 text-xs font-mono text-white placeholder-slate-500 w-44"
              />

              <div className="flex items-center gap-1 p-1 rounded-lg bg-[#0D121B] border border-slate-800">
                {['ALL', 'BUY', 'SELL'].map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => {
                      setSide(s);
                      setPage(1);
                    }}
                    className={`px-3 py-1 rounded text-xs font-medium ${
                      side === s ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>

              <select
                value={strategy}
                onChange={(e) => {
                  setStrategy(e.target.value);
                  setPage(1);
                }}
                className="px-3 py-2 rounded-lg bg-[#0D121B] border border-slate-800 text-xs text-slate-200"
              >
                <option value="ALL">All Strategies</option>
                <option value="moving_average">Moving Average Crossover</option>
                <option value="mean_reversion">Mean Reversion (Z-Score)</option>
                <option value="buy_and_hold">Buy & Hold Benchmark</option>
                <option value="manual_portfolio">Manual Order</option>
                <option value="initial_allocation">Initial Allocation</option>
              </select>
            </div>

            {error && (
              <div className="p-4 rounded-xl border border-red-900/60 bg-red-950/30 text-xs text-red-300">
                {error}
              </div>
            )}

            <div className="border border-slate-800 rounded-xl bg-[#0D121B] overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-800 text-slate-400">
                      <th className="py-3 px-4 font-medium">Date</th>
                      <th className="py-3 px-4 font-medium">Symbol</th>
                      <th className="py-3 px-4 font-medium">Side</th>
                      <th className="py-3 px-4 font-medium">Strategy</th>
                      <th className="py-3 px-4 font-medium text-right">Qty</th>
                      <th className="py-3 px-4 font-medium text-right">Price</th>
                      <th className="py-3 px-4 font-medium text-right">Fee</th>
                      <th className="py-3 px-4 font-medium text-right">Realized P&L</th>
                      <th className="py-3 px-4 font-medium">Notes</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {loading ? (
                      <tr>
                        <td colSpan={9} className="py-8 text-center text-slate-400">
                          Loading trade ledger...
                        </td>
                      </tr>
                    ) : trades.length === 0 ? (
                      <tr>
                        <td colSpan={9} className="py-10 text-center text-slate-400">
                          No simulated trades match your current filters. Run a backtest or place an
                          order on the Dashboard.
                        </td>
                      </tr>
                    ) : (
                      trades.map((t) => (
                        <tr key={t.id} className="hover:bg-slate-900/50">
                          <td className="py-3 px-4 font-mono text-slate-400">{t.tradeDate}</td>
                          <td className="py-3 px-4 font-mono font-semibold text-white">
                            <Link to={`/stocks/${t.symbol}`} className="hover:text-emerald-400">
                              {t.symbol}
                            </Link>
                          </td>
                          <td
                            className={`py-3 px-4 font-mono font-semibold ${
                              t.side === 'BUY' ? 'text-emerald-400' : 'text-red-400'
                            }`}
                          >
                            {t.side}
                          </td>
                          <td className="py-3 px-4 text-slate-300">{strategyLabel(t.strategy)}</td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-200">
                            {t.quantity.toFixed(2)}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-200">
                            {formatCurrency(t.price)}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-400">
                            {formatCurrency(t.fee)}
                          </td>
                          <td
                            className={`py-3 px-4 text-right font-mono tabular-nums ${
                              t.pnl > 0
                                ? 'text-emerald-400'
                                : t.pnl < 0
                                ? 'text-red-400'
                                : 'text-slate-500'
                            }`}
                          >
                            {t.side === 'SELL' ? formatSignedCurrency(t.pnl) : '—'}
                          </td>
                          <td className="py-3 px-4 text-slate-400 max-w-xs truncate">{t.reason}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              <div className="px-4 py-3 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
                <span>Page {page}</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="px-3 py-1.5 rounded border border-slate-800 hover:border-slate-600 disabled:opacity-40"
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    disabled={trades.length < 30}
                    onClick={() => setPage((p) => p + 1)}
                    className="px-3 py-1.5 rounded border border-slate-800 hover:border-slate-600 disabled:opacity-40"
                  >
                    Next
                  </button>
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </AppShell>
  );
}
