# AlgoTrade REST API Documentation

All endpoints are served under `/api`. Synthetic market prices are generated deterministically across 12 multi-sector equities (504 trading days each) and explicitly labeled `isSynthetic: true`.

## Authentication

Protected endpoints require `Authorization: Bearer <token>`, accepting either:
- Server-signed JWT issued by `POST /api/auth/register` or `POST /api/auth/login`
- Firebase ID Token obtained via Google Sign-In (`POST /api/auth/firebase-sync`)

| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Public | Service & C++20 engine health check |
| `POST` | `/api/auth/register` | Public | Register user (scrypt hash) & receive JWT + seeded starter portfolio |
| `POST` | `/api/auth/login` | Public | Authenticate email/password & receive JWT |
| `POST` | `/api/auth/firebase-sync` | Bearer | Sync Google Sign-In user to PostgreSQL |
| `GET` | `/api/auth/me` | Bearer | Retrieve authenticated user profile |
| `PATCH` | `/api/auth/profile` | Bearer | Update display name, risk profile, default capital, commission bps |
| `GET` | `/api/stocks` | Public | Paginated, filterable stock catalog sorted via C++20 `TradingEngine` |
| `GET` | `/api/stocks/:symbol` | Public | Historical OHLCV series + SMA(10)/SMA(30) overlays |
| `POST` | `/api/stocks/:symbol/segment-query` | Public | C++20 `SegmentTree` O(log n) range sum, min, max & optional point update |
| `GET` | `/api/stocks/:symbol/binary-search?date=YYYY-MM-DD` | Public | C++20 O(log n) binary search for exact or prior trading session |
| `GET` | `/api/stocks/:symbol/dp-analysis?k=3&fee=2` | Public | C++20 Stock Buy/Sell DP (5 variants) + O(n log n) LIS |
| `GET` | `/api/dashboard/summary` | Optional | Aggregated portfolio KPIs, growth curve, allocation, top stocks, recent trades |
| `GET` | `/api/portfolios` | Bearer | List user portfolios with mark-to-market holdings |
| `POST` | `/api/portfolios` | Bearer | Create a new synthetic portfolio |
| `POST` | `/api/portfolios/:id/orders` | Bearer | Execute simulated BUY/SELL order persisted in PostgreSQL |
| `POST` | `/api/backtests/run` | Optional | Run C++20 causal `BacktestEngine`; persists to PostgreSQL if signed in |
| `POST` | `/api/backtests/compare` | Public | Compare Moving Average, Mean Reversion, and Buy & Hold side by side |
| `GET` | `/api/backtests` | Bearer | Paginated user backtest archive |
| `POST` | `/api/optimizer/knapsack` | Optional | Run C++20 0/1 Knapsack DP optimizer vs equal-weight benchmark |
| `GET` | `/api/optimizer/history` | Bearer | Retrieve persisted optimization runs |
| `GET` | `/api/network/correlation` | Public | C++20 `StockGraph` Pearson correlations, BFS, DFS, Components, Dijkstra, Kruskal MST |
| `GET` | `/api/trades` | Bearer | Paginated, filterable simulated trade ledger |
| `GET` | `/api/analytics/performance` | Optional | Drawdown profile, daily return histogram, sector risk-return, backtest metrics |
