#pragma once

#include "dynamic_programming.hpp"
#include "graph.hpp"
#include "models.hpp"
#include "segment_tree.hpp"
#include "strategies.hpp"

#include <algorithm>
#include <cmath>
#include <memory>
#include <stdexcept>
#include <string>
#include <unordered_map>
#include <vector>

namespace algotrade {

struct EquityPoint {
    std::string date;
    double price = 0.0;
    double equity = 0.0;
    double dailyReturnPct = 0.0;
    double drawdownPct = 0.0;
    double shortSma = 0.0;
    double longSma = 0.0;
    bool hasShortSma = false;
    bool hasLongSma = false;
};

struct BacktestMetrics {
    double initialCapital = 0.0;
    double finalPortfolioValue = 0.0;
    double totalReturnPct = 0.0;
    double cagrPct = 0.0;
    double sharpeRatio = 0.0;
    double maxDrawdownPct = 0.0;
    double winRatePct = 0.0;
    int numberOfTrades = 0;
    int closedRoundTrips = 0;
    double averageProfitPerTrade = 0.0;
    double totalFeesPaid = 0.0;
};

struct BacktestResult {
    std::string symbol;
    std::string strategyId;
    std::string strategyName;
    std::string parametersDescription;
    BacktestMetrics metrics;
    std::vector<Trade> trades;
    std::vector<EquityPoint> equityCurve;
};

/**
 * RiskAnalyzer computes institutional-grade performance and risk statistics
 * from an equity curve and executed trade ledger.
 */
class RiskAnalyzer {
public:
    static BacktestMetrics analyze(double initialCapital,
                                   const std::vector<EquityPoint>& equityCurve,
                                   const std::vector<Trade>& trades,
                                   double riskFreeAnnualRate = 0.02) {
        BacktestMetrics m;
        m.initialCapital = initialCapital;
        m.finalPortfolioValue = equityCurve.empty() ? initialCapital : equityCurve.back().equity;
        m.numberOfTrades = static_cast<int>(trades.size());

        if (initialCapital > 0.0) {
            m.totalReturnPct = ((m.finalPortfolioValue - initialCapital) / initialCapital) * 100.0;
        }

        // CAGR based on trading days (~252/yr)
        size_t n = equityCurve.size();
        if (n > 1 && initialCapital > 0.0 && m.finalPortfolioValue > 0.0) {
            double years = static_cast<double>(n - 1) / 252.0;
            if (years > 1e-6) {
                double ratio = m.finalPortfolioValue / initialCapital;
                m.cagrPct = (std::pow(ratio, 1.0 / years) - 1.0) * 100.0;
            }
        }

        // Max Drawdown and Daily Returns for Annualized Sharpe Ratio
        double peak = initialCapital;
        double maxDd = 0.0;
        std::vector<double> dailyReturns;
        dailyReturns.reserve(n > 0 ? n - 1 : 0);

        for (size_t i = 0; i < n; ++i) {
            double eq = equityCurve[i].equity;
            if (eq > peak) peak = eq;
            if (peak > 0.0) {
                double dd = ((peak - eq) / peak) * 100.0;
                if (dd > maxDd) maxDd = dd;
            }
            if (i > 0 && equityCurve[i - 1].equity > 0.0) {
                dailyReturns.push_back((eq - equityCurve[i - 1].equity) / equityCurve[i - 1].equity);
            }
        }
        m.maxDrawdownPct = maxDd;

        if (dailyReturns.size() >= 2) {
            double dailyRf = riskFreeAnnualRate / 252.0;
            double sumExcess = 0.0;
            for (double r : dailyReturns) sumExcess += (r - dailyRf);
            double meanExcess = sumExcess / static_cast<double>(dailyReturns.size());

            double varSum = 0.0;
            for (double r : dailyReturns) {
                double d = (r - dailyRf) - meanExcess;
                varSum += d * d;
            }
            double stdDev = std::sqrt(varSum / static_cast<double>(dailyReturns.size() - 1));
            if (stdDev > 1e-12) {
                m.sharpeRatio = (meanExcess / stdDev) * std::sqrt(252.0);
            }
        }

        // Closed trade win rate & average PnL
        int closedCount = 0;
        int wins = 0;
        double sumPnl = 0.0;
        double totalFees = 0.0;
        for (const auto& t : trades) {
            totalFees += t.fee;
            if (t.side == "SELL") {
                closedCount++;
                sumPnl += t.pnl;
                if (t.pnl > 0.0) wins++;
            }
        }
        m.closedRoundTrips = closedCount;
        m.totalFeesPaid = totalFees;
        if (closedCount > 0) {
            m.winRatePct = (static_cast<double>(wins) / static_cast<double>(closedCount)) * 100.0;
            m.averageProfitPerTrade = sumPnl / static_cast<double>(closedCount);
        }

        return m;
    }
};

/**
 * BacktestEngine executes any TradingStrategy polymorphically with strict causality:
 * Signals generated using close data up to bar `t` are executed at bar `t+1` OPEN price
 * (plus transaction fee & slippage) to eliminate look-ahead bias completely.
 */
class BacktestEngine {
public:
    struct Config {
        double initialInvestment = 100000.0;
        double commissionRate = 0.001; // 0.10% per side
        double slippageRate = 0.0005;  // 0.05% execution slippage
        size_t overlayShortWindow = 10;
        size_t overlayLongWindow = 30;
    };

    BacktestResult run(const Stock& stock,
                       const TradingStrategy& strategy,
                       const Config& config) const {
        if (config.initialInvestment <= 0.0) {
            throw std::invalid_argument("Initial investment must be positive");
        }
        const HistoricalData& hist = stock.history();
        if (hist.size() < 2) {
            throw std::invalid_argument("Backtest requires at least 2 historical price bars");
        }

        Portfolio portfolio(config.initialInvestment);
        std::vector<EquityPoint> curve;
        curve.reserve(hist.size());

        auto shortSma = hist.slidingWindowSMA(config.overlayShortWindow);
        auto longSma = hist.slidingWindowSMA(config.overlayLongWindow);

        Signal pendingSignal = Signal::HOLD;
        double peakEquity = config.initialInvestment;

        for (size_t i = 0; i < hist.size(); ++i) {
            const PricePoint& bar = hist.at(i);

            // Step 1: Execute any pending signal from previous bar's close at TODAY's open
            // (eliminates look-ahead bias)
            if (pendingSignal == Signal::BUY) {
                double fillPrice = bar.open * (1.0 + config.slippageRate);
                portfolio.executeBuy(stock.symbol(), bar.date, fillPrice,
                                     config.commissionRate, strategy.describeParameters() + " BUY signal");
                pendingSignal = Signal::HOLD;
            } else if (pendingSignal == Signal::SELL) {
                double fillPrice = bar.open * (1.0 - config.slippageRate);
                portfolio.executeSellAll(stock.symbol(), bar.date, fillPrice,
                                         config.commissionRate, strategy.describeParameters() + " SELL signal");
                pendingSignal = Signal::HOLD;
            }

            // Step 2: Mark-to-market at bar close
            std::unordered_map<std::string, double> markPrice{{stock.symbol(), bar.close}};
            double equity = portfolio.totalEquity(markPrice);
            if (equity > peakEquity) peakEquity = equity;
            double ddPct = peakEquity > 0.0 ? ((peakEquity - equity) / peakEquity) * 100.0 : 0.0;
            double dailyRetPct = 0.0;
            if (!curve.empty() && curve.back().equity > 0.0) {
                dailyRetPct = ((equity - curve.back().equity) / curve.back().equity) * 100.0;
            }

            EquityPoint pt;
            pt.date = bar.date;
            pt.price = bar.close;
            pt.equity = equity;
            pt.dailyReturnPct = dailyRetPct;
            pt.drawdownPct = ddPct;
            if (!std::isnan(shortSma[i])) {
                pt.hasShortSma = true;
                pt.shortSma = shortSma[i];
            }
            if (!std::isnan(longSma[i])) {
                pt.hasLongSma = true;
                pt.longSma = longSma[i];
            }
            curve.push_back(pt);

            // Step 3: Evaluate strategy strictly on bars [0..i] to queue order for bar i+1
            if (i + 1 < hist.size()) {
                bool isHolding = portfolio.holdingQuantity(stock.symbol()) > 1e-9;
                pendingSignal = strategy.generateSignal(hist, i, isHolding);
            }
        }

        BacktestResult res;
        res.symbol = stock.symbol();
        res.strategyId = strategy.id();
        res.strategyName = strategy.name();
        res.parametersDescription = strategy.describeParameters();
        res.trades = portfolio.trades();
        res.equityCurve = std::move(curve);
        res.metrics = RiskAnalyzer::analyze(config.initialInvestment, res.equityCurve, res.trades);
        return res;
    }
};

/**
 * TradingEngine orchestrates the stock registry (unordered_map), performance ranking,
 * polymorphic strategy factory, backtesting engine, segment tree queries, and DSA analytics.
 */
class TradingEngine {
public:
    void registerStock(Stock stock) {
        std::string sym = stock.symbol();
        stocks_[sym] = std::move(stock);
    }

    const Stock* findStock(const std::string& symbol) const {
        auto it = stocks_.find(symbol);
        return it != stocks_.end() ? &it->second : nullptr;
    }

    std::vector<std::pair<std::string, double>> sortStocksByPerformance(bool descending = true) const {
        std::vector<std::pair<std::string, double>> ranked;
        ranked.reserve(stocks_.size());
        for (const auto& [sym, stk] : stocks_) {
            ranked.emplace_back(sym, stk.totalReturnPct());
        }
        std::sort(ranked.begin(), ranked.end(),
                  [descending](const auto& a, const auto& b) {
                      if (std::abs(a.second - b.second) > 1e-12) {
                          return descending ? (a.second > b.second) : (a.second < b.second);
                      }
                      return a.first < b.first;
                  });
        return ranked;
    }

    static std::unique_ptr<TradingStrategy> createStrategy(
        const std::string& strategyId,
        size_t shortWindow = 10,
        size_t longWindow = 30,
        size_t lookback = 20,
        double entryZ = -1.5,
        double exitZ = 0.5) {
        if (strategyId == "moving_average") {
            return std::make_unique<MovingAverageStrategy>(shortWindow, longWindow);
        }
        if (strategyId == "mean_reversion") {
            return std::make_unique<MeanReversionStrategy>(lookback, entryZ, exitZ);
        }
        if (strategyId == "buy_and_hold") {
            return std::make_unique<BuyAndHoldStrategy>();
        }
        throw std::invalid_argument("Unsupported strategy: " + strategyId);
    }

    BacktestResult runBacktest(const std::string& symbol,
                               const TradingStrategy& strategy,
                               const BacktestEngine::Config& config) const {
        const Stock* stock = findStock(symbol);
        if (!stock) {
            throw std::invalid_argument("Stock not found in TradingEngine registry: " + symbol);
        }
        return backtestEngine_.run(*stock, strategy, config);
    }

private:
    std::unordered_map<std::string, Stock> stocks_;
    BacktestEngine backtestEngine_;
};

} // namespace algotrade
