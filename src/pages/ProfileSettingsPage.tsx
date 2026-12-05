import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Save } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { useAuth } from '../context/AuthContext';
import { api, extractApiError } from '../lib/api';
import { formatCurrency, formatPct } from '../lib/format';

interface PortfolioItem {
  id: number;
  name: string;
  description: string;
  initialCash: number;
  cashBalance: number;
  totalValue: number;
  totalPnl: number;
  totalPnlPct: number;
  holdings: Array<{
    id: number;
    symbol: string;
    quantity: number;
    avgCost: number;
    marketValue: number;
  }>;
}

export function ProfileSettingsPage() {
  const { user, updateProfile, authProvider } = useAuth();

  const [fullName, setFullName] = useState(user?.fullName || '');
  const [riskProfile, setRiskProfile] = useState<'conservative' | 'moderate' | 'aggressive'>(
    user?.riskProfile || 'moderate'
  );
  const [defaultCapital, setDefaultCapital] = useState(user?.defaultCapital || 100000);
  const [commissionBps, setCommissionBps] = useState(user?.commissionBps || 10);
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState<string | null>(null);
  const [saveErr, setSaveErr] = useState<string | null>(null);
  const [avatarErr, setAvatarErr] = useState(false);

  // Portfolios management
  const [portfolios, setPortfolios] = useState<PortfolioItem[]>([]);
  const [newPortName, setNewPortName] = useState('');
  const [newPortDesc, setNewPortDesc] = useState('');
  const [newPortCash, setNewPortCash] = useState(100000);
  const [creatingPort, setCreatingPort] = useState(false);
  const [portMsg, setPortMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    setFullName(user.fullName);
    setRiskProfile(user.riskProfile);
    setDefaultCapital(user.defaultCapital);
    setCommissionBps(user.commissionBps);

    api
      .get('/portfolios')
      .then((res) => setPortfolios(res.data.items || []))
      .catch(() => {});
  }, [user]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSaveMsg(null);
    setSaveErr(null);
    try {
      await updateProfile({
        fullName,
        riskProfile,
        defaultCapital: Number(defaultCapital),
        commissionBps: Number(commissionBps),
      });
      setSaveMsg('Account preferences saved to PostgreSQL.');
    } catch (err) {
      setSaveErr(extractApiError(err, 'Failed to save preferences.'));
    } finally {
      setSaving(false);
    }
  };

  const handleCreatePortfolio = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingPort(true);
    setPortMsg(null);
    try {
      await api.post('/portfolios', {
        name: newPortName,
        description: newPortDesc,
        initialCash: Number(newPortCash),
      });
      setNewPortName('');
      setNewPortDesc('');
      const { data } = await api.get('/portfolios');
      setPortfolios(data.items || []);
      setPortMsg('Created new synthetic portfolio.');
    } catch (err) {
      setSaveErr(extractApiError(err, 'Failed to create portfolio.'));
    } finally {
      setCreatingPort(false);
    }
  };

  return (
    <AppShell>
      {!user ? (
        <div className="p-8 rounded-xl border border-slate-800 bg-[#0D121B] text-center space-y-4">
          <h2 className="text-lg font-bold text-white">Sign in to manage profile & portfolios</h2>
          <p className="text-sm text-slate-400">
            Persist default risk settings, commission assumptions, and custom multi-asset portfolios
            in PostgreSQL.
          </p>
          <Link
            to="/auth"
            className="inline-flex px-5 py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs"
          >
            Sign In or Register
          </Link>
        </div>
      ) : (
        <div className="space-y-6">
          <div>
            <h2 className="text-xl font-bold text-white tracking-tight">
              Analyst Profile & Portfolio Settings
            </h2>
            <p className="text-sm text-slate-400 mt-1">
              Manage default backtesting assumptions and create synthetic research portfolios.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Profile Form */}
            <div className="lg:col-span-6 p-6 rounded-xl border border-slate-800 bg-[#0D121B] space-y-6">
              <div className="flex items-center gap-4">
                <div className="w-16 h-16 rounded-xl overflow-hidden border border-slate-700 bg-slate-900 shrink-0">
                  {!avatarErr ? (
                    <img
                      src="/src/assets/images/avatar_quant_analyst_1796357051927.jpg"
                      alt="Quantitative analyst profile portrait"
                      referrerPolicy="no-referrer"
                      onError={() => setAvatarErr(true)}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center font-mono text-lg font-bold text-emerald-400">
                      {user.fullName.slice(0, 2).toUpperCase()}
                    </div>
                  )}
                </div>
                <div>
                  <h3 className="text-base font-semibold text-white">{user.fullName}</h3>
                  <p className="text-xs text-slate-400">{user.email}</p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Role: {user.role} · Auth: {authProvider === 'firebase' ? 'Google Sign-In' : 'JWT Session'}
                  </p>
                </div>
              </div>

              <form onSubmit={handleSaveProfile} className="space-y-4">
                <div>
                  <label className="block text-xs text-slate-400 mb-1.5">Display Name</label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg bg-[#080B10] border border-slate-800 text-sm text-white"
                  />
                </div>

                <div>
                  <label className="block text-xs text-slate-400 mb-1.5">Risk Profile</label>
                  <select
                    value={riskProfile}
                    onChange={(e) =>
                      setRiskProfile(e.target.value as 'conservative' | 'moderate' | 'aggressive')
                    }
                    className="w-full px-3.5 py-2.5 rounded-lg bg-[#080B10] border border-slate-800 text-sm text-white"
                  >
                    <option value="conservative">Conservative (Low Drawdown Tolerance)</option>
                    <option value="moderate">Moderate (Balanced Sharpe Focus)</option>
                    <option value="aggressive">Aggressive (High Growth / Volatility)</option>
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs text-slate-400 mb-1.5">
                      Default Backtest Capital ($)
                    </label>
                    <input
                      type="number"
                      min={1000}
                      step={5000}
                      value={defaultCapital}
                      onChange={(e) => setDefaultCapital(Number(e.target.value))}
                      className="w-full px-3.5 py-2.5 rounded-lg bg-[#080B10] border border-slate-800 text-sm font-mono text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1.5">
                      Default Commission (bps)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={200}
                      value={commissionBps}
                      onChange={(e) => setCommissionBps(Number(e.target.value))}
                      className="w-full px-3.5 py-2.5 rounded-lg bg-[#080B10] border border-slate-800 text-sm font-mono text-white"
                    />
                  </div>
                </div>

                {saveErr && <p className="text-xs text-red-400">{saveErr}</p>}
                {saveMsg && <p className="text-xs text-emerald-400">{saveMsg}</p>}

                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-semibold text-xs inline-flex items-center gap-2"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{saving ? 'Saving...' : 'Save Settings'}</span>
                </button>
              </form>
            </div>

            {/* Portfolio Creation & List */}
            <div className="lg:col-span-6 space-y-6">
              <div className="p-6 rounded-xl border border-slate-800 bg-[#0D121B]">
                <h3 className="text-base font-semibold text-white mb-1">Create New Portfolio</h3>
                <p className="text-xs text-slate-400 mb-4">
                  Spin up an isolated synthetic research book stored in PostgreSQL.
                </p>

                <form onSubmit={handleCreatePortfolio} className="space-y-3.5">
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Portfolio Name</label>
                    <input
                      type="text"
                      required
                      minLength={2}
                      value={newPortName}
                      onChange={(e) => setNewPortName(e.target.value)}
                      placeholder="e.g. Semiconductor Momentum Book"
                      className="w-full px-3.5 py-2 rounded-lg bg-[#080B10] border border-slate-800 text-xs text-white placeholder-slate-500"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs text-slate-400 mb-1">Description</label>
                      <input
                        type="text"
                        value={newPortDesc}
                        onChange={(e) => setNewPortDesc(e.target.value)}
                        placeholder="Optional strategy notes"
                        className="w-full px-3.5 py-2 rounded-lg bg-[#080B10] border border-slate-800 text-xs text-white placeholder-slate-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-400 mb-1">Initial Cash ($)</label>
                      <input
                        type="number"
                        min={1000}
                        step={5000}
                        value={newPortCash}
                        onChange={(e) => setNewPortCash(Number(e.target.value))}
                        className="w-full px-3.5 py-2 rounded-lg bg-[#080B10] border border-slate-800 text-xs font-mono text-white"
                      />
                    </div>
                  </div>
                  {portMsg && <p className="text-xs text-emerald-400">{portMsg}</p>}
                  <button
                    type="submit"
                    disabled={creatingPort}
                    className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{creatingPort ? 'Creating...' : 'Create Portfolio'}</span>
                  </button>
                </form>
              </div>

              <div className="p-6 rounded-xl border border-slate-800 bg-[#0D121B]">
                <h3 className="text-base font-semibold text-white mb-3">
                  Your Portfolios ({portfolios.length})
                </h3>
                <div className="divide-y divide-slate-800/80">
                  {portfolios.map((p) => (
                    <div key={p.id} className="py-3.5 flex items-center justify-between gap-4">
                      <div>
                        <p className="text-sm font-semibold text-white">{p.name}</p>
                        <p className="text-xs text-slate-500">
                          {p.holdings.length} positions · Cash {formatCurrency(p.cashBalance)}
                        </p>
                      </div>
                      <div className="text-right font-mono tabular-nums">
                        <p className="text-sm font-semibold text-white">
                          {formatCurrency(p.totalValue)}
                        </p>
                        <p
                          className={`text-xs ${
                            p.totalPnlPct >= 0 ? 'text-emerald-400' : 'text-red-400'
                          }`}
                        >
                          {formatPct(p.totalPnlPct)}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
