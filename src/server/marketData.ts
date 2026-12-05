export interface PricePoint {
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface SyntheticStock {
  symbol: string;
  name: string;
  sector: string;
  description: string;
  marketCapBillions: number;
  lotSize: number;
  expectedAnnualReturnPct: number;
  annualizedVolatilityPct: number;
  latestPrice: number;
  previousClose: number;
  dailyChangePct: number;
  totalReturnPct: number;
  high52w: number;
  low52w: number;
  isSynthetic: true;
  dataSource: string;
  prices: PricePoint[];
}

interface StockSeedSpec {
  symbol: string;
  name: string;
  sector: string;
  description: string;
  startPrice: number;
  annualDrift: number;
  annualVol: number;
  marketBeta: number;
  sectorBeta: number;
  marketCapBillions: number;
  lotSize: number;
  seedOffset: number;
}

const DATA_SOURCE_LABEL = 'Synthetic Quantitative Simulation (Non-Live Market Data)';

const STOCK_SPECS: StockSeedSpec[] = [
  {
    symbol: 'AURA',
    name: 'Aura Systems Corp.',
    sector: 'Technology',
    description: 'Enterprise cloud orchestration and distributed telemetry software.',
    startPrice: 162.4,
    annualDrift: 0.21,
    annualVol: 0.26,
    marketBeta: 1.05,
    sectorBeta: 0.72,
    marketCapBillions: 412,
    lotSize: 20,
    seedOffset: 101,
  },
  {
    symbol: 'STRX',
    name: 'Stratos Cloud Inc.',
    sector: 'Technology',
    description: 'Hyperscale storage infrastructure and zero-trust identity fabric.',
    startPrice: 284.1,
    annualDrift: 0.18,
    annualVol: 0.23,
    marketBeta: 0.98,
    sectorBeta: 0.75,
    marketCapBillions: 685,
    lotSize: 15,
    seedOffset: 202,
  },
  {
    symbol: 'QNTM',
    name: 'Quantum Silicon Ltd.',
    sector: 'Semiconductors',
    description: 'High-throughput tensor accelerators and photonic interconnects.',
    startPrice: 118.5,
    annualDrift: 0.34,
    annualVol: 0.38,
    marketBeta: 1.25,
    sectorBeta: 0.85,
    marketCapBillions: 520,
    lotSize: 25,
    seedOffset: 303,
  },
  {
    symbol: 'VLTG',
    name: 'Voltage Micro Devices',
    sector: 'Semiconductors',
    description: 'Low-power edge silicon and automotive radar chipsets.',
    startPrice: 94.2,
    annualDrift: 0.24,
    annualVol: 0.33,
    marketBeta: 1.18,
    sectorBeta: 0.82,
    marketCapBillions: 218,
    lotSize: 30,
    seedOffset: 404,
  },
  {
    symbol: 'MRDN',
    name: 'Meridian Bancorp',
    sector: 'Financials',
    description: 'Institutional clearing, commercial lending, and treasury markets.',
    startPrice: 146.8,
    annualDrift: 0.13,
    annualVol: 0.21,
    marketBeta: 0.92,
    sectorBeta: 0.80,
    marketCapBillions: 310,
    lotSize: 25,
    seedOffset: 505,
  },
  {
    symbol: 'VANG',
    name: 'Vanguardia Capital Group',
    sector: 'Financials',
    description: 'Global asset management, credit underwriting, and prime brokerage.',
    startPrice: 212.0,
    annualDrift: 0.15,
    annualVol: 0.24,
    marketBeta: 1.02,
    sectorBeta: 0.78,
    marketCapBillions: 194,
    lotSize: 20,
    seedOffset: 606,
  },
  {
    symbol: 'HLIX',
    name: 'Helix Therapeutics',
    sector: 'Healthcare',
    description: 'Precision biologics and automated clinical diagnostics platforms.',
    startPrice: 132.6,
    annualDrift: 0.14,
    annualVol: 0.19,
    marketBeta: 0.62,
    sectorBeta: 0.76,
    marketCapBillions: 176,
    lotSize: 30,
    seedOffset: 707,
  },
  {
    symbol: 'VITA',
    name: 'Vitalis MedTech AG',
    sector: 'Healthcare',
    description: 'Robotic surgical instrumentation and continuous patient monitoring.',
    startPrice: 178.9,
    annualDrift: 0.11,
    annualVol: 0.17,
    marketBeta: 0.58,
    sectorBeta: 0.74,
    marketCapBillions: 248,
    lotSize: 20,
    seedOffset: 808,
  },
  {
    symbol: 'SOLR',
    name: 'Solara Grid Energy',
    sector: 'Energy',
    description: 'Utility-scale battery storage, grid balancing, and solar generation.',
    startPrice: 74.5,
    annualDrift: 0.16,
    annualVol: 0.29,
    marketBeta: 0.75,
    sectorBeta: 0.81,
    marketCapBillions: 98,
    lotSize: 50,
    seedOffset: 909,
  },
  {
    symbol: 'PTRX',
    name: 'Petrolex Resources',
    sector: 'Energy',
    description: 'Integrated midstream logistics, LNG terminals, and refining.',
    startPrice: 108.3,
    annualDrift: 0.09,
    annualVol: 0.25,
    marketBeta: 0.71,
    sectorBeta: 0.79,
    marketCapBillions: 265,
    lotSize: 40,
    seedOffset: 1010,
  },
  {
    symbol: 'KINT',
    name: 'Kinetix Robotics',
    sector: 'Industrials',
    description: 'Autonomous warehouse logistics and precision CNC factory systems.',
    startPrice: 88.4,
    annualDrift: 0.22,
    annualVol: 0.28,
    marketBeta: 0.95,
    sectorBeta: 0.68,
    marketCapBillions: 114,
    lotSize: 40,
    seedOffset: 1111,
  },
  {
    symbol: 'AERO',
    name: 'Aerosafe Defense Systems',
    sector: 'Industrials',
    description: 'Avionics telemetry, orbital propulsion, and satellite navigation.',
    startPrice: 196.2,
    annualDrift: 0.12,
    annualVol: 0.18,
    marketBeta: 0.65,
    sectorBeta: 0.65,
    marketCapBillions: 228,
    lotSize: 20,
    seedOffset: 1212,
  },
];

// Deterministic PRNG (Mulberry32) + Box-Muller Gaussian sampler
function createRng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function createNormalSampler(seed: number) {
  const rand = createRng(seed);
  return () => {
    const u1 = Math.max(1e-9, rand());
    const u2 = rand();
    return Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
  };
}

function generateTradingDates(count: number): string[] {
  const dates: string[] = [];
  const d = new Date(Date.UTC(2025, 0, 2));
  while (dates.length < count) {
    const day = d.getUTCDay();
    if (day !== 0 && day !== 6) {
      dates.push(d.toISOString().slice(0, 10));
    }
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return dates;
}

function buildSyntheticUniverse(): SyntheticStock[] {
  const numDays = 504; // 2 trading years
  const dates = generateTradingDates(numDays);
  const dt = 1 / 252;
  const sqrtDt = Math.sqrt(dt);

  // Common market factor
  const marketNormal = createNormalSampler(42001);
  const marketShocks = Array.from({ length: numDays }, () => marketNormal());

  // Sector-specific factors (creates genuine sector correlation clusters for graph algorithms)
  const sectors = Array.from(new Set(STOCK_SPECS.map((s) => s.sector)));
  const sectorShocks: Record<string, number[]> = {};
  sectors.forEach((sec, idx) => {
    const norm = createNormalSampler(53000 + idx * 97);
    sectorShocks[sec] = Array.from({ length: numDays }, () => norm());
  });

  return STOCK_SPECS.map((spec) => {
    const idioNormal = createNormalSampler(71000 + spec.seedOffset * 31);
    const volRand = createRng(82000 + spec.seedOffset * 17);
    const prices: PricePoint[] = [];

    let prevClose = spec.startPrice;
    const dailyReturns: number[] = [];

    for (let i = 0; i < numDays; i++) {
      // Combine market shock + sector shock + idiosyncratic shock + mild cyclicality
      const cycle = Math.sin(i / 24 + spec.seedOffset) * 0.0012;
      const zCombined =
        0.38 * spec.marketBeta * marketShocks[i] +
        0.52 * spec.sectorBeta * sectorShocks[spec.sector][i] +
        0.55 * idioNormal();

      const dailyRet =
        (spec.annualDrift - 0.5 * spec.annualVol * spec.annualVol) * dt +
        spec.annualVol * sqrtDt * zCombined +
        cycle;

      const clampedRet = Math.max(-0.085, Math.min(0.085, dailyRet));
      const open = Number((prevClose * (1 + (volRand() - 0.5) * 0.004)).toFixed(2));
      const close = Number(Math.max(5.0, prevClose * Math.exp(clampedRet)).toFixed(2));
      const spread = Math.abs(close - open) + prevClose * (0.004 + volRand() * 0.011);
      const high = Number((Math.max(open, close) + spread * 0.55).toFixed(2));
      const low = Number(Math.max(1.0, Math.min(open, close) - spread * 0.45).toFixed(2));
      const baseVol = Math.round((spec.marketCapBillions * 14000) * (0.7 + volRand() * 0.8 + Math.abs(clampedRet) * 18));

      prices.push({
        date: dates[i],
        open,
        high,
        low,
        close,
        volume: baseVol,
      });

      if (i > 0) {
        dailyReturns.push((close - prevClose) / prevClose);
      }
      prevClose = close;
    }

    const latest = prices[prices.length - 1];
    const prev = prices[prices.length - 2];
    const first = prices[0];
    const last252 = prices.slice(-252);
    const high52w = Math.max(...last252.map((p) => p.high));
    const low52w = Math.min(...last252.map((p) => p.low));

    const meanRet = dailyReturns.reduce((a, b) => a + b, 0) / dailyReturns.length;
    const varRet =
      dailyReturns.reduce((acc, r) => acc + (r - meanRet) ** 2, 0) /
      Math.max(1, dailyReturns.length - 1);
    const annualizedVolPct = Math.sqrt(varRet) * Math.sqrt(252) * 100;
    const cagrPct = (Math.pow(latest.close / first.close, 252 / (numDays - 1)) - 1) * 100;

    return {
      symbol: spec.symbol,
      name: spec.name,
      sector: spec.sector,
      description: spec.description,
      marketCapBillions: spec.marketCapBillions,
      lotSize: spec.lotSize,
      expectedAnnualReturnPct: Number(Math.max(3.5, Math.min(36, cagrPct)).toFixed(2)),
      annualizedVolatilityPct: Number(annualizedVolPct.toFixed(2)),
      latestPrice: latest.close,
      previousClose: prev.close,
      dailyChangePct: Number((((latest.close - prev.close) / prev.close) * 100).toFixed(2)),
      totalReturnPct: Number((((latest.close - first.close) / first.close) * 100).toFixed(2)),
      high52w: Number(high52w.toFixed(2)),
      low52w: Number(low52w.toFixed(2)),
      isSynthetic: true,
      dataSource: DATA_SOURCE_LABEL,
      prices,
    };
  });
}

let cachedUniverse: SyntheticStock[] | null = null;
let cachedMap: Map<string, SyntheticStock> | null = null;

export function getSyntheticStocks(): SyntheticStock[] {
  if (!cachedUniverse) {
    cachedUniverse = buildSyntheticUniverse();
    cachedMap = new Map(cachedUniverse.map((s) => [s.symbol, s]));
  }
  return cachedUniverse;
}

export function getSyntheticStock(symbol: string): SyntheticStock | undefined {
  if (!cachedMap) {
    getSyntheticStocks();
  }
  return cachedMap!.get(symbol.toUpperCase());
}

export function getMarketSummaryMetrics() {
  const stocks = getSyntheticStocks();
  const advancers = stocks.filter((s) => s.dailyChangePct >= 0).length;
  const decliners = stocks.length - advancers;
  const avgDailyReturnPct =
    stocks.reduce((acc, s) => acc + s.dailyChangePct, 0) / stocks.length;
  const avgAnnualVolPct =
    stocks.reduce((acc, s) => acc + s.annualizedVolatilityPct, 0) / stocks.length;

  // Composite Equal-Weight Synthetic Index over last 60 days
  const days = stocks[0].prices.length;
  const indexSeries = [];
  const startIdx = Math.max(0, days - 90);
  const bases = stocks.map((s) => s.prices[startIdx].close);
  for (let i = startIdx; i < days; i++) {
    const level =
      (stocks.reduce((acc, s, idx) => acc + s.prices[i].close / bases[idx], 0) /
        stocks.length) *
      1000;
    indexSeries.push({
      date: stocks[0].prices[i].date,
      indexValue: Number(level.toFixed(2)),
    });
  }

  return {
    isSynthetic: true,
    dataSource: DATA_SOURCE_LABEL,
    totalTrackedSymbols: stocks.length,
    advancers,
    decliners,
    avgDailyReturnPct: Number(avgDailyReturnPct.toFixed(2)),
    avgAnnualVolPct: Number(avgAnnualVolPct.toFixed(2)),
    asOfDate: stocks[0].prices[days - 1].date,
    indexSeries,
  };
}
