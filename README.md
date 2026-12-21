# AlgoTrade — Algorithmic Trading & Portfolio Backtesting Platform

**AlgoTrade** is a full-stack quantitative research, strategy backtesting, and algorithmic portfolio analytics platform powered by an independent **C++20 STL algorithm engine**, **PostgreSQL** persistence, and an institutional dark **React + TypeScript + Recharts** frontend.

> **Synthetic Data Notice:** All equities (`AURA`, `STRX`, `QNTM`, `VLTG`, `MRDN`, `VANG`, `HLIX`, `VITA`, `SOLR`, `PTRX`, `KINT`, `AERO`) are generated deterministically via a multi-factor geometric Brownian motion + sector correlation simulation across 504 trading sessions. No synthetic price is represented as live market data.

---

## Project Structure

```text
/
├── engine/                     # Independent C++20 OOP & DSA Algorithm Engine
│   ├── include/algotrade/      # json.hpp, models.hpp, segment_tree.hpp, graph.hpp,
│   │                           # dynamic_programming.hpp, strategies.hpp, backtest_engine.hpp
│   ├── src/main.cpp            # Subprocess JSON IPC binary (algotrade_engine)
│   ├── bindings/               # Optional pybind11 native Python extension wrapper
│   ├── tests/test_engine.cpp   # C++20 unit test suite (6 comprehensive test suites)
│   ├── CMakeLists.txt
│   └── Makefile
├── src/                        # React + TypeScript Frontend & Express/Drizzle Runtime Backend
│   ├── db/                     # Drizzle ORM PostgreSQL schema, connection pool, repository
│   ├── server/                 # REST routes, C++20 IPC bridge, auth (JWT + Firebase), synthetic data
│   ├── pages/                  # All 11 AlgoTrade views
│   ├── components/             # Bloomberg-inspired AppShell layout
│   ├── context/                # AuthContext (in-memory token storage)
│   └── lib/                    # Axios API client, Firebase client, financial formatters
├── backend/                    # Standalone Python FastAPI + SQLAlchemy + Pydantic reference service
├── database/schema.sql         # Standalone PostgreSQL DDL schema for Docker Compose
├── tests/                      # Vitest integration tests, Python bridge tests, Playwright E2E spec
├── docs/API.md                 # Complete REST API reference
├── server.ts                   # Live full-stack Express + Vite server (port 3000)
├── Dockerfile                  # Production web + C++20 engine container
└── docker-compose.yml          # PostgreSQL 16 + Web + FastAPI orchestration
```

---

## Implemented OOP & DSA Concepts (C++20 Engine)

### Object-Oriented Design
- **Abstraction & Strategy Pattern:** Abstract `TradingStrategy` base class with pure virtual `generateSignal()` enforcing strict causality (no look-ahead bias).
- **Inheritance & Runtime Polymorphism:** `MovingAverageStrategy`, `MeanReversionStrategy`, and `BuyAndHoldStrategy` instantiated via `TradingEngine::createStrategy` and executed polymorphically by `BacktestEngine`.
- **Domain Encapsulation:** `PricePoint`, `HistoricalData`, `Stock`, `Trade`, `Portfolio`, `RiskAnalyzer`, `BacktestEngine`, and `TradingEngine`.

### Data Structures & Algorithms
1. **Arrays & Hashing:** `std::vector<PricePoint>` OHLCV storage, `std::unordered_map<std::string, Stock>` registry, performance sorting, O(log n) `binarySearchByDate`, O(n) sliding-window moving averages, and O(1) prefix-sum range queries.
2. **Segment Tree (`SegmentTree`):** O(log n) range sum, range minimum, range maximum, and point updates on historical stock prices.
3. **Graph Algorithms (`StockGraph` + `DisjointSetUnion`):** Pearson return correlation adjacency list transformed via Mantegna distance $d(u,v) = \sqrt{2(1 - \rho(u,v))}$, powering BFS, DFS, DSU Connected Components, Dijkstra's Shortest Path, and Kruskal's Minimum Spanning Tree.
4. **Dynamic Programming (`DynamicProgrammingAnalyzer`):**
   - Stock Buy & Sell: One transaction, Unlimited transactions, At most $K$ transactions, With transaction fee, and With 1-day cooldown.
   - Portfolio Optimization: 0/1 Knapsack under discrete budget constraint with equal-weight comparison.
   - Longest Increasing Subsequence: O(n log n) patience sorting with full date/price trend reconstruction.

---

## Environment Variables

Runtime PostgreSQL connections use the platform-provided variables via the `pg` Object Method:
- `SQL_HOST`, `SQL_DB_NAME`, `SQL_USER`, `SQL_PASSWORD` (runtime app pool)
- `SQL_ADMIN_USER`, `SQL_ADMIN_PASSWORD` (Drizzle Kit migrations)
- `JWT_SECRET` *(optional — falls back to cryptographically random in-memory 32-byte key if unset)*

### Firebase Config (Git-Ignored)
`firebase-applet-config.json` is excluded from Git in `.gitignore` so credentials are never committed to GitHub. When cloning from GitHub, copy the template and fill in your own Firebase web app values before building:

```bash
cp firebase-applet-config.example.json firebase-applet-config.json
```

---

## Commands to Build, Run & Test

```bash
# 1. Build C++20 engine & run C++ unit tests
make -C engine all test

# 2. Install Node dependencies & run full-stack dev server (port 3000)
npm install
npm run dev

# 3. Run Vitest full-stack & C++ bridge integration tests
npm test

# 4. Run Python C++20 engine bridge tests
python3 -m unittest discover -s tests -p "*_test.py" -v

# 5. Type-check & production frontend build
npm run lint
npm run build

# 6. Docker Compose (local deployment with PostgreSQL + FastAPI + Web)
docker compose up --build
```

---

## Known Limitations
- **Synthetic Market Data:** Prices are simulated deterministically rather than streamed from paid live market feeds; backtest results do not predict real-world market performance.
- **0/1 Knapsack Assumptions:** The discrete lot optimizer maximizes historical annualized return under a capital cap without modeling cross-asset covariance penalties (unlike Markowitz Mean-Variance Optimization).
- **Subprocess Bridge Fallback:** When `pybind11` or `cmake` are unavailable in a host image, both Node.js and Python invoke the compiled C++20 `algotrade_engine` binary safely via `execFile` / `subprocess.run` JSON stdin/stdout IPC.
- **Playwright Browser Binaries:** The E2E spec (`tests/e2e/algotrade.spec.ts`) requires installing Playwright browser binaries (`npx playwright install`) in CI or local environments before executing.
