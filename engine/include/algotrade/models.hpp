#pragma once

#include <algorithm>
#include <cmath>
#include <optional>
#include <stdexcept>
#include <string>
#include <unordered_map>
#include <vector>

namespace algotrade {

struct PricePoint {
    std::string date; // YYYY-MM-DD (lexicographically sortable)
    double open = 0.0;
    double high = 0.0;
    double low = 0.0;
    double close = 0.0;
    long long volume = 0;
};

/**
 * HistoricalData encapsulates a chronological OHLCV time series
 * and provides O(1) prefix-sum range queries, O(log n) binary search by date,
 * and O(n) sliding window moving averages.
 */
class HistoricalData {
public:
    HistoricalData() = default;
    explicit HistoricalData(std::vector<PricePoint> points)
        : points_(std::move(points)) {
        std::sort(points_.begin(), points_.end(),
                  [](const PricePoint& a, const PricePoint& b) { return a.date < b.date; });
        rebuildPrefixSums();
    }

    size_t size() const { return points_.size(); }
    bool empty() const { return points_.empty(); }
    const PricePoint& at(size_t idx) const { return points_.at(idx); }
    const std::vector<PricePoint>& points() const { return points_; }

    std::vector<double> closes() const {
        std::vector<double> result;
        result.reserve(points_.size());
        for (const auto& p : points_) result.push_back(p.close);
        return result;
    }

    std::vector<std::string> dates() const {
        std::vector<std::string> result;
        result.reserve(points_.size());
        for (const auto& p : points_) result.push_back(p.date);
        return result;
    }

    /**
     * Binary search for a historical price point on or closest before targetDate.
     * Complexity: O(log n).
     */
    struct BinarySearchResult {
        bool exactMatch = false;
        int index = -1;
        std::optional<PricePoint> point;
    };

    BinarySearchResult binarySearchByDate(const std::string& targetDate) const {
        BinarySearchResult res;
        if (points_.empty()) return res;

        int lo = 0;
        int hi = static_cast<int>(points_.size()) - 1;
        int bestIdx = -1;

        while (lo <= hi) {
            int mid = lo + (hi - lo) / 2;
            if (points_[mid].date == targetDate) {
                res.exactMatch = true;
                res.index = mid;
                res.point = points_[mid];
                return res;
            } else if (points_[mid].date < targetDate) {
                bestIdx = mid;
                lo = mid + 1;
            } else {
                hi = mid - 1;
            }
        }

        if (bestIdx != -1) {
            res.index = bestIdx;
            res.point = points_[bestIdx];
        }
        return res;
    }

    /**
     * O(1) prefix-sum range sum over closing prices [left, right] inclusive.
     */
    double rangeSumClose(size_t left, size_t right) const {
        if (points_.empty() || left > right || right >= points_.size()) {
            throw std::out_of_range("Invalid prefix-sum range");
        }
        return prefixClose_[right + 1] - prefixClose_[left];
    }

    /**
     * O(1) prefix-sum range average over closing prices [left, right] inclusive.
     */
    double rangeAverageClose(size_t left, size_t right) const {
        return rangeSumClose(left, right) / static_cast<double>(right - left + 1);
    }

    /**
     * O(n) sliding window simple moving average.
     * For indices < window - 1, emits NaN (or null in JSON).
     */
    std::vector<double> slidingWindowSMA(size_t window) const {
        std::vector<double> sma(points_.size(), std::nan(""));
        if (window == 0 || points_.empty()) return sma;

        double runningSum = 0.0;
        for (size_t i = 0; i < points_.size(); ++i) {
            runningSum += points_[i].close;
            if (i >= window) {
                runningSum -= points_[i - window].close;
            }
            if (i + 1 >= window) {
                sma[i] = runningSum / static_cast<double>(window);
            }
        }
        return sma;
    }

    /**
     * Strictly causal rolling mean and standard deviation using [idx - window + 1, idx].
     * Prevents look-ahead bias by never inspecting indices > idx.
     */
    std::pair<double, double> causalWindowStats(size_t idx, size_t window) const {
        if (window == 0 || idx >= points_.size() || idx + 1 < window) {
            throw std::invalid_argument("Insufficient causal history for window stats");
        }
        size_t start = idx + 1 - window;
        double mean = rangeAverageClose(start, idx);
        double varianceSum = 0.0;
        for (size_t i = start; i <= idx; ++i) {
            double diff = points_[i].close - mean;
            varianceSum += diff * diff;
        }
        double stddev = std::sqrt(varianceSum / static_cast<double>(window));
        return {mean, stddev};
    }

    HistoricalData sliceByDate(const std::string& startDate, const std::string& endDate) const {
        std::vector<PricePoint> filtered;
        for (const auto& p : points_) {
            if ((startDate.empty() || p.date >= startDate) &&
                (endDate.empty() || p.date <= endDate)) {
                filtered.push_back(p);
            }
        }
        return HistoricalData(std::move(filtered));
    }

private:
    std::vector<PricePoint> points_;
    std::vector<double> prefixClose_;

    void rebuildPrefixSums() {
        prefixClose_.assign(points_.size() + 1, 0.0);
        for (size_t i = 0; i < points_.size(); ++i) {
            prefixClose_[i + 1] = prefixClose_[i] + points_[i].close;
        }
    }
};

class Stock {
public:
    Stock() = default;
    Stock(std::string symbol, std::string name, std::string sector, HistoricalData history)
        : symbol_(std::move(symbol)),
          name_(std::move(name)),
          sector_(std::move(sector)),
          history_(std::move(history)) {}

    const std::string& symbol() const { return symbol_; }
    const std::string& name() const { return name_; }
    const std::string& sector() const { return sector_; }
    const HistoricalData& history() const { return history_; }

    double latestPrice() const {
        return history_.empty() ? 0.0 : history_.at(history_.size() - 1).close;
    }

    double totalReturnPct() const {
        if (history_.size() < 2) return 0.0;
        double first = history_.at(0).close;
        double last = history_.at(history_.size() - 1).close;
        if (first <= 0.0) return 0.0;
        return ((last - first) / first) * 100.0;
    }

    double annualizedVolatility() const {
        if (history_.size() < 3) return 0.0;
        std::vector<double> rets;
        rets.reserve(history_.size() - 1);
        for (size_t i = 1; i < history_.size(); ++i) {
            double prev = history_.at(i - 1).close;
            if (prev > 0.0) {
                rets.push_back((history_.at(i).close - prev) / prev);
            }
        }
        if (rets.size() < 2) return 0.0;
        double mean = 0.0;
        for (double r : rets) mean += r;
        mean /= static_cast<double>(rets.size());
        double var = 0.0;
        for (double r : rets) {
            double d = r - mean;
            var += d * d;
        }
        var /= static_cast<double>(rets.size() - 1);
        return std::sqrt(var) * std::sqrt(252.0);
    }

private:
    std::string symbol_;
    std::string name_;
    std::string sector_;
    HistoricalData history_;
};

struct Trade {
    std::string symbol;
    std::string side; // "BUY" or "SELL"
    std::string date;
    double price = 0.0;
    double quantity = 0.0;
    double fee = 0.0;
    double pnl = 0.0; // realized PnL on SELL trades
    std::string reason;
};

class Portfolio {
public:
    explicit Portfolio(double initialCash = 100000.0)
        : initialCash_(initialCash), cash_(initialCash) {}

    double initialCash() const { return initialCash_; }
    double cash() const { return cash_; }

    double holdingQuantity(const std::string& symbol) const {
        auto it = holdings_.find(symbol);
        return it != holdings_.end() ? it->second : 0.0;
    }

    double averageCost(const std::string& symbol) const {
        auto it = avgCost_.find(symbol);
        return it != avgCost_.end() ? it->second : 0.0;
    }

    const std::unordered_map<std::string, double>& holdings() const { return holdings_; }
    const std::vector<Trade>& trades() const { return trades_; }

    bool executeBuy(const std::string& symbol, const std::string& date, double price,
                    double feeRate, const std::string& reason) {
        if (price <= 0.0 || cash_ <= 1e-6) return false;
        double maxSpendable = cash_ / (1.0 + feeRate);
        double qty = maxSpendable / price;
        if (qty <= 1e-9) return false;

        double cost = qty * price;
        double fee = cost * feeRate;
        double prevQty = holdingQuantity(symbol);
        double prevAvg = averageCost(symbol);
        double newQty = prevQty + qty;
        avgCost_[symbol] = ((prevQty * prevAvg) + cost + fee) / newQty;
        holdings_[symbol] = newQty;
        cash_ = std::max(0.0, cash_ - cost - fee);

        trades_.push_back(Trade{symbol, "BUY", date, price, qty, fee, 0.0, reason});
        return true;
    }

    bool executeSellAll(const std::string& symbol, const std::string& date, double price,
                        double feeRate, const std::string& reason) {
        double qty = holdingQuantity(symbol);
        if (price <= 0.0 || qty <= 1e-9) return false;

        double proceeds = qty * price;
        double fee = proceeds * feeRate;
        double netProceeds = proceeds - fee;
        double costBasis = qty * averageCost(symbol);
        double realizedPnl = netProceeds - costBasis;

        cash_ += netProceeds;
        holdings_.erase(symbol);
        avgCost_.erase(symbol);

        trades_.push_back(Trade{symbol, "SELL", date, price, qty, fee, realizedPnl, reason});
        return true;
    }

    double totalEquity(const std::unordered_map<std::string, double>& currentPrices) const {
        double eq = cash_;
        for (const auto& [sym, qty] : holdings_) {
            auto it = currentPrices.find(sym);
            if (it != currentPrices.end()) {
                eq += qty * it->second;
            }
        }
        return eq;
    }

private:
    double initialCash_;
    double cash_;
    std::unordered_map<std::string, double> holdings_;
    std::unordered_map<std::string, double> avgCost_;
    std::vector<Trade> trades_;
};

} // namespace algotrade
