#include "algotrade/backtest_engine.hpp"
#include "algotrade/dynamic_programming.hpp"
#include "algotrade/graph.hpp"
#include "algotrade/json.hpp"
#include "algotrade/models.hpp"
#include "algotrade/segment_tree.hpp"
#include "algotrade/strategies.hpp"

#include <cassert>
#include <cmath>
#include <iomanip>
#include <iostream>
#include <stdexcept>
#include <string>
#include <vector>

using namespace algotrade;

namespace {

int testsPassed = 0;

void assertClose(double a, double b, double eps, const std::string& label) {
    if (std::abs(a - b) > eps) {
        std::cerr << "FAIL [" << label << "]: expected " << b << ", got " << a << std::endl;
        std::exit(1);
    }
}

void assertTrue(bool cond, const std::string& label) {
    if (!cond) {
        std::cerr << "FAIL [" << label << "]" << std::endl;
        std::exit(1);
    }
}

void testArraysHashingPrefixBinarySearch() {
    std::vector<PricePoint> pts = {
        {"2025-01-03", 104, 106, 102, 105, 1000},
        {"2025-01-01", 100, 101, 99, 100, 1000},
        {"2025-01-02", 101, 105, 100, 102, 1000},
        {"2025-01-06", 108, 112, 107, 110, 1000},
        {"2025-01-07", 110, 115, 109, 113, 1000}
    };
    HistoricalData hist(pts);

    // Chronological sorting verified
    assertTrue(hist.at(0).date == "2025-01-01", "HistoricalData chronological sort");
    assertClose(hist.rangeSumClose(0, 2), 307.0, 1e-6, "Prefix sum range [0..2]");
    assertClose(hist.rangeAverageClose(1, 3), (102.0 + 105.0 + 110.0) / 3.0, 1e-6, "Prefix average [1..3]");

    // Binary search exact and closest-before (weekend gap)
    auto exact = hist.binarySearchByDate("2025-01-03");
    assertTrue(exact.exactMatch && exact.index == 2 && exact.point->close == 105.0, "Binary search exact match");

    auto closest = hist.binarySearchByDate("2025-01-05");
    assertTrue(!closest.exactMatch && closest.index == 2 && closest.point->date == "2025-01-03", "Binary search closest before");

    auto beforeStart = hist.binarySearchByDate("2024-12-31");
    assertTrue(!beforeStart.exactMatch && beforeStart.index == -1 && !beforeStart.point.has_value(), "Binary search before dataset");

    // Sliding window SMA
    auto sma3 = hist.slidingWindowSMA(3);
    assertTrue(std::isnan(sma3[0]) && std::isnan(sma3[1]), "SMA warmup NaN");
    assertClose(sma3[2], 307.0 / 3.0, 1e-6, "SMA window index 2");
    assertClose(sma3[4], (105.0 + 110.0 + 113.0) / 3.0, 1e-6, "SMA window index 4");

    // TradingEngine unordered_map lookup + sorting
    TradingEngine eng;
    eng.registerStock(Stock("AAA", "Alpha", "Tech", hist));
    std::vector<PricePoint> ptsB = {
        {"2025-01-01", 100, 100, 100, 100, 100},
        {"2025-01-02", 125, 125, 125, 125, 100}
    };
    eng.registerStock(Stock("BBB", "Beta", "Finance", HistoricalData(ptsB)));
    assertTrue(eng.findStock("AAA") != nullptr && eng.findStock("ZZZ") == nullptr, "unordered_map lookup");
    auto ranked = eng.sortStocksByPerformance(true);
    assertTrue(ranked[0].first == "BBB" && ranked[1].first == "AAA", "Sort stocks by performance");

    testsPassed++;
}

void testSegmentTree() {
    std::vector<double> prices = {10.0, 25.0, 15.0, 40.0, 5.0, 30.0, 20.0};
    SegmentTree st(prices);

    assertClose(st.querySum(0, 6), 145.0, 1e-6, "SegmentTree full sum");
    assertClose(st.queryMin(0, 6), 5.0, 1e-6, "SegmentTree full min");
    assertClose(st.queryMax(0, 6), 40.0, 1e-6, "SegmentTree full max");
    assertClose(st.querySum(1, 3), 80.0, 1e-6, "SegmentTree partial sum");
    assertClose(st.queryMin(1, 3), 15.0, 1e-6, "SegmentTree partial min");
    assertClose(st.queryMax(1, 3), 40.0, 1e-6, "SegmentTree partial max");

    // Point update
    st.updatePoint(4, 50.0);
    assertClose(st.queryMin(0, 6), 10.0, 1e-6, "SegmentTree min after update");
    assertClose(st.queryMax(0, 6), 50.0, 1e-6, "SegmentTree max after update");
    assertClose(st.querySum(0, 6), 190.0, 1e-6, "SegmentTree sum after update");

    // Invalid range exception
    bool threw = false;
    try {
        st.querySum(5, 2);
    } catch (const std::out_of_range&) {
        threw = true;
    }
    assertTrue(threw, "SegmentTree throws on invalid range");

    // Empty dataset safety
    SegmentTree emptyTree;
    assertTrue(emptyTree.empty(), "Empty SegmentTree check");

    testsPassed++;
}

void testGraphAlgorithms() {
    StockGraph g;
    g.addEdge("AAPL", "MSFT", 0.90);
    g.addEdge("MSFT", "NVDA", 0.80);
    g.addEdge("AAPL", "NVDA", 0.50);
    g.addEdge("JPM", "GS", 0.85);
    g.addNode("XOM"); // isolated component

    // Connected components via DSU
    auto comps = g.connectedComponents();
    assertTrue(comps.size() == 3, "Connected components count == 3");

    // BFS & DFS
    auto bfs = g.bfs("AAPL");
    auto dfs = g.dfs("AAPL");
    assertTrue(bfs.size() == 3 && dfs.size() == 3, "BFS/DFS visits component of size 3");

    // Dijkstra shortest path (AAPL -> MSFT -> NVDA has smaller distance than direct AAPL -> NVDA?)
    // d(0.9)=sqrt(0.2)=0.4472, d(0.8)=sqrt(0.4)=0.6324 -> sum = 1.0796 vs direct d(0.5)=sqrt(1.0)=1.0
    auto spDirect = g.dijkstraShortestPath("AAPL", "NVDA");
    assertTrue(spDirect.reachable, "Dijkstra reachable");
    assertClose(spDirect.totalDistance, 1.0, 1e-4, "Dijkstra optimal distance");

    auto spUnreachable = g.dijkstraShortestPath("AAPL", "JPM");
    assertTrue(!spUnreachable.reachable && spUnreachable.path.empty(), "Dijkstra unreachable across components");

    // Kruskal MST should pick (AAPL,MSFT) + (MSFT,NVDA) + (JPM,GS) => 3 edges (spanning forest for 5 nodes, 3 components => 5-3=2? Wait: 3+2+1=6 nodes! 6-3=3 edges!)
    auto mst = g.kruskalMST();
    assertTrue(mst.edges.size() == 3, "Kruskal MST edge count == V - components");

    // Pearson correlation sanity
    double perfect = StockGraph::pearsonCorrelation({1, 2, 3, 4}, {2, 4, 6, 8});
    assertClose(perfect, 1.0, 1e-6, "Pearson correlation +1.0");
    double inverse = StockGraph::pearsonCorrelation({1, 2, 3, 4}, {8, 6, 4, 2});
    assertClose(inverse, -1.0, 1e-6, "Pearson correlation -1.0");

    testsPassed++;
}

void testDynamicProgramming() {
    std::vector<double> prices = {7, 1, 5, 3, 6, 4};
    std::vector<std::string> dates = {"d0", "d1", "d2", "d3", "d4", "d5"};

    // 1A: One transaction -> buy 1, sell 6 = 5
    auto one = DynamicProgrammingAnalyzer::maxProfitOneTransaction(prices);
    assertClose(one.maxProfit, 5.0, 1e-6, "DP 1 transaction");

    // 1B: Unlimited -> (5-1) + (6-3) = 7
    auto unlim = DynamicProgrammingAnalyzer::maxProfitUnlimited(prices);
    assertClose(unlim.maxProfit, 7.0, 1e-6, "DP unlimited transactions");

    // 1C: At most K=2 on {3,2,6,5,0,3} -> (6-2)+(3-0) = 7
    auto atMostK = DynamicProgrammingAnalyzer::maxProfitAtMostK({3, 2, 6, 5, 0, 3}, 2);
    assertClose(atMostK.maxProfit, 7.0, 1e-6, "DP at most K=2 transactions");
    assertClose(DynamicProgrammingAnalyzer::maxProfitAtMostK(prices, 0).maxProfit, 0.0, 1e-6, "DP K=0");

    // 1D: Transaction fee {1,3,2,8,4,9}, fee=2 -> ((8-1)-2) + ((9-4)-2) = 8
    double feeRes = DynamicProgrammingAnalyzer::maxProfitWithFee({1, 3, 2, 8, 4, 9}, 2.0);
    assertClose(feeRes, 8.0, 1e-6, "DP with transaction fee");

    // 1E: Cooldown {1,2,3,0,2} -> buy 1 sell 2, cooldown, buy 0 sell 2 = 3
    double coolRes = DynamicProgrammingAnalyzer::maxProfitWithCooldown({1, 2, 3, 0, 2});
    assertClose(coolRes, 3.0, 1e-6, "DP with cooldown");

    // 2: 0/1 Knapsack Portfolio Optimizer
    std::vector<KnapsackAsset> assets = {
        {"A", "Asset A", 6000.0, 10.0, 0.15},  // profit 600
        {"B", "Asset B", 5000.0, 16.0, 0.20},  // profit 800
        {"C", "Asset C", 5000.0, 14.0, 0.18},  // profit 700
        {"D", "Asset D", 10000.0, 11.0, 0.12}  // profit 1100
    };
    auto opt = DynamicProgrammingAnalyzer::optimizePortfolioKnapsack(assets, 10000.0);
    // Optimal for $10,000 budget is B + C ($10,000 -> $1,500 profit vs D $1,100)
    assertClose(opt.totalAllocated, 10000.0, 1e-4, "Knapsack total allocated");
    assertClose(opt.totalExpectedProfit, 1500.0, 1e-2, "Knapsack optimal profit");
    assertTrue(opt.selectedAssets.size() == 2, "Knapsack selected 2 assets");

    // 3: O(n log n) LIS on {10,9,2,5,3,7,101,18} -> length 4
    auto lis = DynamicProgrammingAnalyzer::longestIncreasingSubsequence(
        {10, 9, 2, 5, 3, 7, 101, 18},
        {"d0", "d1", "d2", "d3", "d4", "d5", "d6", "d7"});
    assertTrue(lis.length == 4 && lis.sequence.size() == 4, "LIS length == 4");
    for (size_t i = 1; i < lis.sequence.size(); ++i) {
        assertTrue(lis.sequence[i].price > lis.sequence[i - 1].price, "LIS strictly increasing");
    }

    // Empty inputs
    assertClose(DynamicProgrammingAnalyzer::maxProfitOneTransaction({}).maxProfit, 0.0, 1e-6, "Empty DP safe");
    assertTrue(DynamicProgrammingAnalyzer::longestIncreasingSubsequence({}, {}).length == 0, "Empty LIS safe");

    testsPassed++;
}

void testBacktestingAndFinancialMetrics() {
    // Construct deterministic synthetic trend + cycle dataset (260 trading days)
    std::vector<PricePoint> pts;
    double price = 100.0;
    for (int i = 0; i < 260; ++i) {
        double wave = std::sin(static_cast<double>(i) / 14.0) * 8.0;
        double close = 100.0 + static_cast<double>(i) * 0.25 + wave;
        double open = (i == 0) ? close : price;
        double high = std::max(open, close) * 1.01;
        double low = std::min(open, close) * 0.99;
        char buf[16];
        int month = 1 + (i / 22);
        int day = 1 + (i % 22);
        std::snprintf(buf, sizeof(buf), "2025-%02d-%02d", std::min(month, 12), day);
        pts.push_back(PricePoint{buf, open, high, low, close, 500000});
        price = close;
    }

    TradingEngine eng;
    eng.registerStock(Stock("SYNTH", "Synthetic Corp", "Tech", HistoricalData(pts)));

    BacktestEngine::Config cfg;
    cfg.initialInvestment = 50000.0;
    cfg.commissionRate = 0.001;
    cfg.slippageRate = 0.0005;

    auto bh = TradingEngine::createStrategy("buy_and_hold");
    auto ma = TradingEngine::createStrategy("moving_average", 10, 30);
    auto mr = TradingEngine::createStrategy("mean_reversion", 10, 30, 15, -1.2, 0.4);

    auto resBH = eng.runBacktest("SYNTH", *bh, cfg);
    auto resMA = eng.runBacktest("SYNTH", *ma, cfg);
    auto resMR = eng.runBacktest("SYNTH", *mr, cfg);

    assertTrue(resBH.trades.size() == 1 && resBH.trades[0].side == "BUY", "Buy & Hold executes 1 entry");
    // Ensure entry happened at index 1 open (no look-ahead bias on day 0 close)
    assertTrue(resBH.trades[0].date == pts[1].date, "Look-ahead bias prevention: executes on next bar open");
    assertTrue(resBH.metrics.totalFeesPaid > 0.0, "Transaction fees accounted for");
    assertTrue(resBH.metrics.finalPortfolioValue > cfg.initialInvestment, "Positive uptrend profit");
    assertTrue(resMA.trades.size() >= 1, "Moving Average generated trades");
    assertTrue(resMR.trades.size() >= 1, "Mean Reversion generated trades");
    assertTrue(resBH.metrics.maxDrawdownPct >= 0.0 && resBH.metrics.maxDrawdownPct <= 100.0, "Valid drawdown bounds");

    // Invalid input tests
    bool threwInvalidStrat = false;
    try {
        MovingAverageStrategy bad(30, 10);
    } catch (const std::invalid_argument&) {
        threwInvalidStrat = true;
    }
    assertTrue(threwInvalidStrat, "Rejects invalid MA parameters");

    bool threwNegCap = false;
    try {
        BacktestEngine::Config badCfg = cfg;
        badCfg.initialInvestment = -100.0;
        eng.runBacktest("SYNTH", *bh, badCfg);
    } catch (const std::invalid_argument&) {
        threwNegCap = true;
    }
    assertTrue(threwNegCap, "Rejects non-positive initial capital");

    testsPassed++;
}

void testLargeDatasetPerformance() {
    // 5,000 bars stress test for SegmentTree, LIS O(n log n), and BacktestEngine
    constexpr size_t N = 5000;
    std::vector<double> prices(N);
    std::vector<std::string> dates(N);
    for (size_t i = 0; i < N; ++i) {
        prices[i] = 100.0 + std::sin(static_cast<double>(i) * 0.05) * 20.0 + static_cast<double>(i) * 0.02;
        dates[i] = std::to_string(i);
    }
    SegmentTree st(prices);
    double sum = st.querySum(500, 4500);
    assertTrue(sum > 0.0, "Large dataset SegmentTree query");

    auto lis = DynamicProgrammingAnalyzer::longestIncreasingSubsequence(prices, dates);
    assertTrue(lis.length > 50, "Large dataset O(n log n) LIS");

    testsPassed++;
}

} // namespace

int main() {
    testArraysHashingPrefixBinarySearch();
    testSegmentTree();
    testGraphAlgorithms();
    testDynamicProgramming();
    testBacktestingAndFinancialMetrics();
    testLargeDatasetPerformance();
    std::cout << "ALL C++20 ENGINE UNIT TESTS PASSED (" << testsPassed << "/6 suites)" << std::endl;
    return 0;
}
