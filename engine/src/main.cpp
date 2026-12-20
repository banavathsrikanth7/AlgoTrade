#include "algotrade/backtest_engine.hpp"
#include "algotrade/dynamic_programming.hpp"
#include "algotrade/graph.hpp"
#include "algotrade/json.hpp"
#include "algotrade/models.hpp"
#include "algotrade/segment_tree.hpp"
#include "algotrade/strategies.hpp"

#include <iostream>
#include <iterator>
#include <sstream>
#include <string>
#include <vector>

using namespace algotrade;

namespace {

HistoricalData parseHistoricalData(const JsonValue& arrVal) {
    std::vector<PricePoint> pts;
    const auto& arr = arrVal.asArray();
    pts.reserve(arr.size());
    for (const auto& item : arr) {
        PricePoint p;
        p.date = item.at("date").asString();
        p.open = item.at("open").asDouble();
        p.high = item.at("high").asDouble();
        p.low = item.at("low").asDouble();
        p.close = item.at("close").asDouble();
        p.volume = static_cast<long long>(item.at("volume").asDouble());
        if (p.open <= 0.0) p.open = p.close;
        if (p.high <= 0.0) p.high = p.close;
        if (p.low <= 0.0) p.low = p.close;
        pts.push_back(std::move(p));
    }
    return HistoricalData(std::move(pts));
}

JsonValue serializeBacktestResult(const BacktestResult& r) {
    JsonValue::Object metrics;
    metrics["initialCapital"] = r.metrics.initialCapital;
    metrics["finalPortfolioValue"] = r.metrics.finalPortfolioValue;
    metrics["totalReturnPct"] = r.metrics.totalReturnPct;
    metrics["cagrPct"] = r.metrics.cagrPct;
    metrics["sharpeRatio"] = r.metrics.sharpeRatio;
    metrics["maxDrawdownPct"] = r.metrics.maxDrawdownPct;
    metrics["winRatePct"] = r.metrics.winRatePct;
    metrics["numberOfTrades"] = r.metrics.numberOfTrades;
    metrics["closedRoundTrips"] = r.metrics.closedRoundTrips;
    metrics["averageProfitPerTrade"] = r.metrics.averageProfitPerTrade;
    metrics["totalFeesPaid"] = r.metrics.totalFeesPaid;

    JsonValue::Array trades;
    for (const auto& t : r.trades) {
        JsonValue::Object to;
        to["symbol"] = t.symbol;
        to["side"] = t.side;
        to["date"] = t.date;
        to["price"] = t.price;
        to["quantity"] = t.quantity;
        to["fee"] = t.fee;
        to["pnl"] = t.pnl;
        to["reason"] = t.reason;
        trades.push_back(std::move(to));
    }

    JsonValue::Array curve;
    for (const auto& pt : r.equityCurve) {
        JsonValue::Object po;
        po["date"] = pt.date;
        po["price"] = pt.price;
        po["equity"] = pt.equity;
        po["dailyReturnPct"] = pt.dailyReturnPct;
        po["drawdownPct"] = pt.drawdownPct;
        po["shortSma"] = pt.hasShortSma ? JsonValue(pt.shortSma) : JsonValue(nullptr);
        po["longSma"] = pt.hasLongSma ? JsonValue(pt.longSma) : JsonValue(nullptr);
        curve.push_back(std::move(po));
    }

    JsonValue::Object out;
    out["symbol"] = r.symbol;
    out["strategyId"] = r.strategyId;
    out["strategyName"] = r.strategyName;
    out["parametersDescription"] = r.parametersDescription;
    out["metrics"] = std::move(metrics);
    out["trades"] = std::move(trades);
    out["equityCurve"] = std::move(curve);
    return out;
}

JsonValue serializeBuySell(const BuySellResult& bs, const std::vector<std::string>& dates) {
    JsonValue::Object o;
    o["maxProfit"] = bs.maxProfit;
    JsonValue::Array txs;
    for (const auto& tx : bs.transactions) {
        JsonValue::Object t;
        t["buyIndex"] = tx.buyIndex;
        t["sellIndex"] = tx.sellIndex;
        t["buyDate"] = (tx.buyIndex >= 0 && static_cast<size_t>(tx.buyIndex) < dates.size())
                           ? dates[tx.buyIndex] : "";
        t["sellDate"] = (tx.sellIndex >= 0 && static_cast<size_t>(tx.sellIndex) < dates.size())
                            ? dates[tx.sellIndex] : "";
        t["buyPrice"] = tx.buyPrice;
        t["sellPrice"] = tx.sellPrice;
        t["profit"] = tx.profit;
        txs.push_back(std::move(t));
    }
    o["transactions"] = std::move(txs);
    return o;
}
// srikanth
JsonValue handleBacktest(const JsonValue& req) {
    std::string symbol = req.at("symbol").asString();
    std::string name = req.hasKey("name") ? req.at("name").asString() : symbol;
    std::string sector = req.hasKey("sector") ? req.at("sector").asString() : "Equity";
    HistoricalData hist = parseHistoricalData(req.at("prices"));

    TradingEngine engine;
    engine.registerStock(Stock(symbol, name, sector, hist));

    std::string strategyId = req.at("strategy").asString();
    const auto& params = req.at("params");
    size_t shortWin = static_cast<size_t>(params.hasKey("shortWindow") ? params.at("shortWindow").asInt(10) : 10);
    size_t longWin = static_cast<size_t>(params.hasKey("longWindow") ? params.at("longWindow").asInt(30) : 30);
    size_t lookback = static_cast<size_t>(params.hasKey("lookback") ? params.at("lookback").asInt(20) : 20);
    double entryZ = params.hasKey("entryZ") ? params.at("entryZ").asDouble(-1.5) : -1.5;
    double exitZ = params.hasKey("exitZ") ? params.at("exitZ").asDouble(0.5) : 0.5;

    auto strategy = TradingEngine::createStrategy(strategyId, shortWin, longWin, lookback, entryZ, exitZ);

    BacktestEngine::Config cfg;
    cfg.initialInvestment = req.hasKey("initialInvestment") ? req.at("initialInvestment").asDouble(100000.0) : 100000.0;
    cfg.commissionRate = req.hasKey("commissionRate") ? req.at("commissionRate").asDouble(0.001) : 0.001;
    cfg.slippageRate = req.hasKey("slippageRate") ? req.at("slippageRate").asDouble(0.0005) : 0.0005;
    cfg.overlayShortWindow = shortWin;
    cfg.overlayLongWindow = longWin;

    BacktestResult res = engine.runBacktest(symbol, *strategy, cfg);
    return serializeBacktestResult(res);
}

JsonValue handleCompareStrategies(const JsonValue& req) {
    std::string symbol = req.at("symbol").asString();
    HistoricalData hist = parseHistoricalData(req.at("prices"));
    TradingEngine engine;
    engine.registerStock(Stock(symbol, symbol, "Equity", hist));

    const auto& params = req.at("params");
    size_t shortWin = static_cast<size_t>(params.hasKey("shortWindow") ? params.at("shortWindow").asInt(10) : 10);
    size_t longWin = static_cast<size_t>(params.hasKey("longWindow") ? params.at("longWindow").asInt(30) : 30);
    size_t lookback = static_cast<size_t>(params.hasKey("lookback") ? params.at("lookback").asInt(20) : 20);
    double entryZ = params.hasKey("entryZ") ? params.at("entryZ").asDouble(-1.5) : -1.5;
    double exitZ = params.hasKey("exitZ") ? params.at("exitZ").asDouble(0.5) : 0.5;

    BacktestEngine::Config cfg;
    cfg.initialInvestment = req.hasKey("initialInvestment") ? req.at("initialInvestment").asDouble(100000.0) : 100000.0;
    cfg.commissionRate = req.hasKey("commissionRate") ? req.at("commissionRate").asDouble(0.001) : 0.001;
    cfg.slippageRate = req.hasKey("slippageRate") ? req.at("slippageRate").asDouble(0.0005) : 0.0005;
    cfg.overlayShortWindow = shortWin;
    cfg.overlayLongWindow = longWin;

    std::vector<std::string> ids = {"moving_average", "mean_reversion", "buy_and_hold"};
    JsonValue::Array results;
    for (const auto& id : ids) {
        auto strat = TradingEngine::createStrategy(id, shortWin, longWin, lookback, entryZ, exitZ);
        results.push_back(serializeBacktestResult(engine.runBacktest(symbol, *strat, cfg)));
    }

    JsonValue::Object out;
    out["symbol"] = symbol;
    out["results"] = std::move(results);
    return out;
}

JsonValue handleSegmentQuery(const JsonValue& req) {
    HistoricalData hist = parseHistoricalData(req.at("prices"));
    std::vector<double> closes = hist.closes();
    SegmentTree seg(closes);

    size_t left = static_cast<size_t>(std::max(0, req.at("left").asInt(0)));
    size_t right = static_cast<size_t>(std::min<int>(static_cast<int>(closes.size()) - 1, req.at("right").asInt(static_cast<int>(closes.size()) - 1)));

    // Optional point update simulation
    bool updated = false;
    if (req.hasKey("pointUpdate") && req.at("pointUpdate").isObject()) {
        const auto& pu = req.at("pointUpdate");
        int idx = pu.at("index").asInt(-1);
        double val = pu.at("value").asDouble(-1.0);
        if (idx >= 0 && static_cast<size_t>(idx) < closes.size() && val > 0.0) {
            seg.updatePoint(static_cast<size_t>(idx), val);
            updated = true;
        }
    }

    SegmentNode node = seg.queryRange(left, right);
    double prefixSum = hist.rangeSumClose(left, right);

    JsonValue::Object out;
    out["leftIndex"] = left;
    out["rightIndex"] = right;
    out["startDate"] = hist.at(left).date;
    out["endDate"] = hist.at(right).date;
    out["count"] = (right - left + 1);
    out["rangeSum"] = node.sum;
    out["rangeAverage"] = node.sum / static_cast<double>(right - left + 1);
    out["rangeMin"] = node.minVal;
    out["rangeMax"] = node.maxVal;
    out["prefixSumBaseline"] = prefixSum;
    out["pointUpdateApplied"] = updated;
    return out;
}

JsonValue handleBinarySearch(const JsonValue& req) {
    HistoricalData hist = parseHistoricalData(req.at("prices"));
    std::string targetDate = req.at("targetDate").asString();
    auto res = hist.binarySearchByDate(targetDate);

    JsonValue::Object out;
    out["targetDate"] = targetDate;
    out["exactMatch"] = res.exactMatch;
    out["index"] = res.index;
    if (res.point.has_value()) {
        JsonValue::Object pt;
        pt["date"] = res.point->date;
        pt["open"] = res.point->open;
        pt["high"] = res.point->high;
        pt["low"] = res.point->low;
        pt["close"] = res.point->close;
        pt["volume"] = static_cast<double>(res.point->volume);
        out["point"] = std::move(pt);
    } else {
        out["point"] = nullptr;
    }
    return out;
}

JsonValue handleDpAnalysis(const JsonValue& req) {
    HistoricalData hist = parseHistoricalData(req.at("prices"));
    std::vector<double> closes = hist.closes();
    std::vector<std::string> dates = hist.dates();
    int k = req.hasKey("k") ? req.at("k").asInt(3) : 3;
    double fee = req.hasKey("transactionFee") ? req.at("transactionFee").asDouble(2.0) : 2.0;

    auto oneTx = DynamicProgrammingAnalyzer::maxProfitOneTransaction(closes);
    auto unlimitedTx = DynamicProgrammingAnalyzer::maxProfitUnlimited(closes);
    auto kTx = DynamicProgrammingAnalyzer::maxProfitAtMostK(closes, k);
    double feeProfit = DynamicProgrammingAnalyzer::maxProfitWithFee(closes, fee);
    double cooldownProfit = DynamicProgrammingAnalyzer::maxProfitWithCooldown(closes);
    auto lis = DynamicProgrammingAnalyzer::longestIncreasingSubsequence(closes, dates);

    JsonValue::Array lisSeq;
    for (const auto& pt : lis.sequence) {
        JsonValue::Object p;
        p["index"] = pt.index;
        p["date"] = pt.date;
        p["price"] = pt.price;
        lisSeq.push_back(std::move(p));
    }

    JsonValue::Object lisObj;
    lisObj["length"] = lis.length;
    lisObj["sequence"] = std::move(lisSeq);

    JsonValue::Object out;
    out["oneTransaction"] = serializeBuySell(oneTx, dates);
    out["unlimitedTransactions"] = serializeBuySell(unlimitedTx, dates);
    out["atMostKTransactions"] = serializeBuySell(kTx, dates);
    out["k"] = k;
    out["withTransactionFee"] = JsonValue::Object{{"fee", fee}, {"maxProfit", feeProfit}};
    out["withCooldown"] = JsonValue::Object{{"maxProfit", cooldownProfit}};
    out["longestIncreasingSubsequence"] = std::move(lisObj);
    return out;
}

JsonValue handlePortfolioOptimize(const JsonValue& req) {
    double budget = req.at("budget").asDouble(50000.0);
    std::vector<KnapsackAsset> assets;
    for (const auto& item : req.at("assets").asArray()) {
        KnapsackAsset a;
        a.symbol = item.at("symbol").asString();
        a.name = item.at("name").asString();
        a.unitCost = item.at("unitCost").asDouble();
        a.expectedReturnPct = item.at("expectedReturnPct").asDouble();
        a.volatility = item.hasKey("volatility") ? item.at("volatility").asDouble() : 0.0;
        assets.push_back(std::move(a));
    }

    auto res = DynamicProgrammingAnalyzer::optimizePortfolioKnapsack(assets, budget);

    JsonValue::Array selected;
    for (const auto& s : res.selectedAssets) {
        JsonValue::Object so;
        so["symbol"] = s.symbol;
        so["name"] = s.name;
        so["cost"] = s.cost;
        so["expectedReturnPct"] = s.expectedReturnPct;
        so["expectedProfit"] = s.expectedProfit;
        so["weightPct"] = s.weightPct;
        selected.push_back(std::move(so));
    }

    JsonValue::Object out;
    out["budget"] = res.budget;
    out["totalAllocated"] = res.totalAllocated;
    out["remainingBudget"] = res.remainingBudget;
    out["totalExpectedProfit"] = res.totalExpectedProfit;
    out["expectedReturnPct"] = res.expectedReturnPct;
    out["equalWeightAllocated"] = res.equalWeightAllocated;
    out["equalWeightExpectedProfit"] = res.equalWeightExpectedProfit;
    out["equalWeightReturnPct"] = res.equalWeightReturnPct;
    out["outperformancePct"] = res.outperformancePct;
    out["budgetGranularity"] = res.budgetGranularity;
    out["selectedAssets"] = std::move(selected);
    return out;
}

JsonValue handleCorrelationNetwork(const JsonValue& req) {
    double threshold = req.hasKey("threshold") ? req.at("threshold").asDouble(0.35) : 0.35;
    std::string startNode = req.hasKey("startSymbol") ? req.at("startSymbol").asString() : "";
    std::string targetNode = req.hasKey("targetSymbol") ? req.at("targetSymbol").asString() : "";

    std::vector<std::string> symbols;
    std::vector<std::vector<double>> returnsList;

    for (const auto& sObj : req.at("series").asArray()) {
        symbols.push_back(sObj.at("symbol").asString());
        std::vector<double> rets;
        const auto& closesArr = sObj.at("closes").asArray();
        for (size_t i = 1; i < closesArr.size(); ++i) {
            double prev = closesArr[i - 1].asDouble();
            double curr = closesArr[i].asDouble();
            if (prev > 0.0) rets.push_back((curr - prev) / prev);
        }
        returnsList.push_back(std::move(rets));
    }

    StockGraph graph = StockGraph::buildFromReturnSeries(symbols, returnsList, threshold);

    if (startNode.empty() && !symbols.empty()) startNode = symbols.front();
    if (targetNode.empty() && symbols.size() > 1) targetNode = symbols.back();

    // Full correlation matrix for heatmap / reference
    JsonValue::Array matrix;
    for (size_t i = 0; i < symbols.size(); ++i) {
        JsonValue::Array row;
        for (size_t j = 0; j < symbols.size(); ++j) {
            double c = (i == j) ? 1.0 : StockGraph::pearsonCorrelation(returnsList[i], returnsList[j]);
            row.push_back(c);
        }
        matrix.push_back(std::move(row));
    }

    auto bfsOrder = graph.bfs(startNode);
    auto dfsOrder = graph.dfs(startNode);
    auto components = graph.connectedComponents();
    auto shortestPath = graph.dijkstraShortestPath(startNode, targetNode);
    auto mst = graph.kruskalMST();

    auto serializeEdges = [](const std::vector<GraphEdge>& edges) {
        JsonValue::Array arr;
        for (const auto& e : edges) {
            JsonValue::Object eo;
            eo["source"] = e.source;
            eo["target"] = e.target;
            eo["correlation"] = e.correlation;
            eo["distance"] = e.distance;
            arr.push_back(std::move(eo));
        }
        return arr;
    };

    auto toJsonStringArr = [](const std::vector<std::string>& v) {
        JsonValue::Array a;
        for (const auto& s : v) a.push_back(s);
        return a;
    };

    JsonValue::Array compArr;
    for (const auto& c : components) {
        compArr.push_back(toJsonStringArr(c));
    }

    JsonValue::Object spObj;
    spObj["source"] = startNode;
    spObj["target"] = targetNode;
    spObj["reachable"] = shortestPath.reachable;
    spObj["totalDistance"] = shortestPath.totalDistance;
    spObj["path"] = toJsonStringArr(shortestPath.path);

    JsonValue::Object mstObj;
    mstObj["totalDistance"] = mst.totalDistance;
    mstObj["edges"] = serializeEdges(mst.edges);

    JsonValue::Object out;
    out["threshold"] = threshold;
    out["distanceFormula"] = "d(u, v) = sqrt(2 * (1 - rho(u, v)))";
    out["nodes"] = toJsonStringArr(graph.nodes());
    out["edges"] = serializeEdges(graph.edges());
    out["correlationMatrix"] = std::move(matrix);
    out["bfs"] = JsonValue::Object{{"start", startNode}, {"order", toJsonStringArr(bfsOrder)}};
    out["dfs"] = JsonValue::Object{{"start", startNode}, {"order", toJsonStringArr(dfsOrder)}};
    out["connectedComponents"] = std::move(compArr);
    out["shortestPath"] = std::move(spObj);
    out["mst"] = std::move(mstObj);
    return out;
}

JsonValue handleSortStocks(const JsonValue& req) {
    TradingEngine engine;
    for (const auto& sObj : req.at("stocks").asArray()) {
        std::string sym = sObj.at("symbol").asString();
        std::string name = sObj.at("name").asString();
        std::string sector = sObj.at("sector").asString();
        HistoricalData hist = parseHistoricalData(sObj.at("prices"));
        engine.registerStock(Stock(sym, name, sector, std::move(hist)));
    }
    bool desc = !req.hasKey("descending") || req.at("descending").asBool(true);
    auto ranked = engine.sortStocksByPerformance(desc);
    JsonValue::Array arr;
    for (const auto& [sym, ret] : ranked) {
        const Stock* s = engine.findStock(sym);
        JsonValue::Object o;
        o["symbol"] = sym;
        o["totalReturnPct"] = ret;
        o["latestPrice"] = s ? s->latestPrice() : 0.0;
        o["annualizedVolatility"] = s ? s->annualizedVolatility() : 0.0;
        arr.push_back(std::move(o));
    }
    return JsonValue::Object{{"ranked", std::move(arr)}};
}

} // namespace

int main() {
    try {
        std::string input((std::istreambuf_iterator<char>(std::cin)),
                          std::istreambuf_iterator<char>());
        if (input.empty()) {
            std::cerr << "{\"error\":\"Empty stdin input\"}" << std::endl;
            return 1;
        }
        JsonValue req = JsonValue::parse(input);
        std::string command = req.at("command").asString();

        JsonValue response;
        if (command == "backtest") {
            response = handleBacktest(req);
        } else if (command == "compare_strategies") {
            response = handleCompareStrategies(req);
        } else if (command == "segment_query") {
            response = handleSegmentQuery(req);
        } else if (command == "binary_search_price") {
            response = handleBinarySearch(req);
        } else if (command == "dp_analysis") {
            response = handleDpAnalysis(req);
        } else if (command == "portfolio_optimize") {
            response = handlePortfolioOptimize(req);
        } else if (command == "correlation_network") {
            response = handleCorrelationNetwork(req);
        } else if (command == "sort_stocks") {
            response = handleSortStocks(req);
        } else {
            throw std::invalid_argument("Unknown engine command: " + command);
        }

        std::cout << response.dump() << std::endl;
        return 0;
    } catch (const std::exception& ex) {
        JsonValue::Object err;
        err["error"] = std::string(ex.what());
        std::cerr << JsonValue(err).dump() << std::endl;
        return 1;
    }
}
