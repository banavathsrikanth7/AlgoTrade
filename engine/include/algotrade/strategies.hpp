#pragma once

#include "models.hpp"
#include <cmath>
#include <memory>
#include <sstream>
#include <stdexcept>
#include <string>

namespace algotrade {

enum class Signal {
    HOLD = 0,
    BUY = 1,
    SELL = 2
};

/**
 * Abstract base class implementing the Strategy Design Pattern.
 * All concrete strategies MUST inspect only causal data up to index `currentIndex`
 * to prevent look-ahead bias.
 */
class TradingStrategy {
public:
    virtual ~TradingStrategy() = default;

    virtual std::string id() const = 0;
    virtual std::string name() const = 0;
    virtual std::string describeParameters() const = 0;

    /**
     * Evaluate signal at bar `currentIndex` given whether a position is currently held.
     */
    virtual Signal generateSignal(const HistoricalData& history,
                                  size_t currentIndex,
                                  bool currentlyHolding) const = 0;
};

/**
 * Moving Average Crossover Strategy using O(1) prefix-sum rolling means.
 * Generates BUY on golden cross (shortSMA > longSMA) and SELL on death cross (shortSMA < longSMA).
 */
class MovingAverageStrategy : public TradingStrategy {
public:
    MovingAverageStrategy(size_t shortWindow = 10, size_t longWindow = 30)
        : shortWindow_(shortWindow), longWindow_(longWindow) {
        if (shortWindow_ == 0 || longWindow_ == 0 || shortWindow_ >= longWindow_) {
            throw std::invalid_argument("MovingAverageStrategy requires 0 < shortWindow < longWindow");
        }
    }

    std::string id() const override { return "moving_average"; }
    std::string name() const override { return "Moving Average Crossover"; }
    std::string describeParameters() const override {
        std::ostringstream oss;
        oss << "SMA(" << shortWindow_ << "/" << longWindow_ << ")";
        return oss.str();
    }

    size_t shortWindow() const { return shortWindow_; }
    size_t longWindow() const { return longWindow_; }

    Signal generateSignal(const HistoricalData& history,
                          size_t currentIndex,
                          bool currentlyHolding) const override {
        if (currentIndex + 1 < longWindow_ || currentIndex == 0) {
            return Signal::HOLD;
        }
        double currShort = history.rangeAverageClose(currentIndex + 1 - shortWindow_, currentIndex);
        double currLong = history.rangeAverageClose(currentIndex + 1 - longWindow_, currentIndex);

        if (!currentlyHolding && currShort > currLong) {
            return Signal::BUY;
        }
        if (currentlyHolding && currShort < currLong) {
            return Signal::SELL;
        }
        return Signal::HOLD;
    }

private:
    size_t shortWindow_;
    size_t longWindow_;
};

/**
 * Mean Reversion Strategy based on rolling Z-score.
 * Buys when price dips zEntry standard deviations below rolling mean;
 * sells when price reverts above zExit standard deviations.
 */
class MeanReversionStrategy : public TradingStrategy {
public:
    MeanReversionStrategy(size_t lookback = 20, double entryZ = -1.5, double exitZ = 0.5)
        : lookback_(lookback), entryZ_(entryZ), exitZ_(exitZ) {
        if (lookback_ < 2) {
            throw std::invalid_argument("MeanReversionStrategy requires lookback >= 2");
        }
        if (entryZ_ >= exitZ_) {
            throw std::invalid_argument("MeanReversionStrategy requires entryZ < exitZ");
        }
    }

    std::string id() const override { return "mean_reversion"; }
    std::string name() const override { return "Mean Reversion (Z-Score)"; }
    std::string describeParameters() const override {
        std::ostringstream oss;
        oss << "Lookback=" << lookback_ << ", EntryZ=" << entryZ_ << ", ExitZ=" << exitZ_;
        return oss.str();
    }

    Signal generateSignal(const HistoricalData& history,
                          size_t currentIndex,
                          bool currentlyHolding) const override {
        if (currentIndex + 1 < lookback_) {
            return Signal::HOLD;
        }
        auto [mean, stddev] = history.causalWindowStats(currentIndex, lookback_);
        if (stddev <= 1e-9) return Signal::HOLD;

        double price = history.at(currentIndex).close;
        double zScore = (price - mean) / stddev;

        if (!currentlyHolding && zScore <= entryZ_) {
            return Signal::BUY;
        }
        if (currentlyHolding && zScore >= exitZ_) {
            return Signal::SELL;
        }
        return Signal::HOLD;
    }

private:
    size_t lookback_;
    double entryZ_;
    double exitZ_;
};

/**
 * Buy and Hold Strategy (Benchmark).
 * Enters on the first bar and maintains exposure through the end of the backtest window.
 */
class BuyAndHoldStrategy : public TradingStrategy {
public:
    std::string id() const override { return "buy_and_hold"; }
    std::string name() const override { return "Buy & Hold Benchmark"; }
    std::string describeParameters() const override { return "Full-period passive exposure"; }

    Signal generateSignal(const HistoricalData& history,
                          size_t currentIndex,
                          bool currentlyHolding) const override {
        if (history.empty()) return Signal::HOLD;
        if (currentIndex == 0 && !currentlyHolding) {
            return Signal::BUY;
        }
        return Signal::HOLD;
    }
};

} // namespace algotrade
