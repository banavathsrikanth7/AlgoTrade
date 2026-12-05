#pragma once

#include <algorithm>
#include <cmath>
#include <limits>
#include <string>
#include <vector>

namespace algotrade {

struct BuySellInterval {
    int buyIndex = -1;
    int sellIndex = -1;
    double buyPrice = 0.0;
    double sellPrice = 0.0;
    double profit = 0.0;
};

struct BuySellResult {
    double maxProfit = 0.0;
    std::vector<BuySellInterval> transactions;
};

struct LISPoint {
    int index = 0;
    std::string date;
    double price = 0.0;
};

struct LISResult {
    int length = 0;
    std::vector<LISPoint> sequence;
};

struct KnapsackAsset {
    std::string symbol;
    std::string name;
    double unitCost = 0.0;       // Minimum discrete capital lot cost (e.g. price * lotSize)
    double expectedReturnPct = 0.0; // Expected annualized return percentage (e.g. 14.5)
    double volatility = 0.0;
};

struct SelectedAllocation {
    std::string symbol;
    std::string name;
    double cost = 0.0;
    double expectedReturnPct = 0.0;
    double expectedProfit = 0.0;
    double weightPct = 0.0;
};

struct KnapsackPortfolioResult {
    double budget = 0.0;
    double totalAllocated = 0.0;
    double remainingBudget = 0.0;
    double totalExpectedProfit = 0.0;
    double expectedReturnPct = 0.0;
    double equalWeightAllocated = 0.0;
    double equalWeightExpectedProfit = 0.0;
    double equalWeightReturnPct = 0.0;
    double outperformancePct = 0.0;
    int budgetGranularity = 100;
    std::vector<SelectedAllocation> selectedAssets;
};

class DynamicProgrammingAnalyzer {
public:
    /**
     * 1A. Stock Buy and Sell: At most ONE transaction.
     * Complexity: O(n) time, O(1) space.
     */
    static BuySellResult maxProfitOneTransaction(const std::vector<double>& prices) {
        BuySellResult res;
        if (prices.size() < 2) return res;

        int minIdx = 0;
        int bestBuy = -1, bestSell = -1;
        double bestProfit = 0.0;

        for (size_t i = 1; i < prices.size(); ++i) {
            if (prices[i] < prices[minIdx]) {
                minIdx = static_cast<int>(i);
            } else if (prices[i] - prices[minIdx] > bestProfit) {
                bestProfit = prices[i] - prices[minIdx];
                bestBuy = minIdx;
                bestSell = static_cast<int>(i);
            }
        }

        res.maxProfit = bestProfit;
        if (bestBuy != -1 && bestSell != -1 && bestProfit > 0.0) {
            res.transactions.push_back(BuySellInterval{
                bestBuy, bestSell, prices[bestBuy], prices[bestSell], bestProfit
            });
        }
        return res;
    }

    /**
     * 1B. Stock Buy and Sell: UNLIMITED transactions (no fee, no cooldown).
     * Complexity: O(n) time.
     */
    static BuySellResult maxProfitUnlimited(const std::vector<double>& prices) {
        BuySellResult res;
        if (prices.size() < 2) return res;

        size_t i = 0;
        size_t n = prices.size();
        while (i + 1 < n) {
            while (i + 1 < n && prices[i + 1] <= prices[i]) ++i;
            int buy = static_cast<int>(i);
            while (i + 1 < n && prices[i + 1] >= prices[i]) ++i;
            int sell = static_cast<int>(i);
            if (sell > buy && prices[sell] > prices[buy]) {
                double profit = prices[sell] - prices[buy];
                res.maxProfit += profit;
                res.transactions.push_back(BuySellInterval{
                    buy, sell, prices[buy], prices[sell], profit
                });
            }
        }
        return res;
    }

    /**
     * 1C. Stock Buy and Sell: At most K transactions.
     * Complexity: O(n * min(k, n/2)) time.
     */
    static BuySellResult maxProfitAtMostK(const std::vector<double>& prices, int k) {
        BuySellResult res;
        size_t n = prices.size();
        if (n < 2 || k <= 0) return res;

        if (static_cast<size_t>(k) >= n / 2) {
            return maxProfitUnlimited(prices);
        }

        std::vector<std::vector<double>> dp(k + 1, std::vector<double>(n, 0.0));
        for (int t = 1; t <= k; ++t) {
            double maxDiff = -prices[0];
            for (size_t d = 1; d < n; ++d) {
                dp[t][d] = std::max(dp[t][d - 1], prices[d] + maxDiff);
                maxDiff = std::max(maxDiff, dp[t - 1][d] - prices[d]);
            }
        }

        res.maxProfit = dp[k][n - 1];

        // Reconstruct transactions backwards
        int t = k;
        int d = static_cast<int>(n) - 1;
        while (t > 0 && d > 0) {
            if (std::abs(dp[t][d] - dp[t][d - 1]) < 1e-9) {
                --d;
            } else {
                int sellDay = d;
                double target = dp[t][sellDay] - prices[sellDay];
                int buyDay = sellDay - 1;
                while (buyDay >= 0) {
                    if (std::abs((dp[t - 1][buyDay] - prices[buyDay]) - target) < 1e-6) {
                        break;
                    }
                    --buyDay;
                }
                if (buyDay >= 0 && prices[sellDay] > prices[buyDay]) {
                    res.transactions.push_back(BuySellInterval{
                        buyDay, sellDay, prices[buyDay], prices[sellDay],
                        prices[sellDay] - prices[buyDay]
                    });
                    d = buyDay - 1;
                    --t;
                } else {
                    break;
                }
            }
        }
        std::reverse(res.transactions.begin(), res.transactions.end());
        return res;
    }

    /**
     * 1D. Stock Buy and Sell: Unlimited transactions with flat transaction fee per trade.
     * Complexity: O(n) time, O(1) space.
     */
    static double maxProfitWithFee(const std::vector<double>& prices, double fee) {
        if (prices.size() < 2) return 0.0;
        double effectiveFee = std::max(0.0, fee);
        double cash = 0.0;
        double hold = -prices[0];

        for (size_t i = 1; i < prices.size(); ++i) {
            double nextCash = std::max(cash, hold + prices[i] - effectiveFee);
            double nextHold = std::max(hold, cash - prices[i]);
            cash = nextCash;
            hold = nextHold;
        }
        return std::max(0.0, cash);
    }

    /**
     * 1E. Stock Buy and Sell: Unlimited transactions with 1-day cooldown after selling.
     * Complexity: O(n) time, O(1) space.
     */
    static double maxProfitWithCooldown(const std::vector<double>& prices) {
        if (prices.size() < 2) return 0.0;
        double held = -prices[0];
        double sold = 0.0;
        double rest = 0.0;

        for (size_t i = 1; i < prices.size(); ++i) {
            double prevHeld = held;
            double prevSold = sold;
            double prevRest = rest;

            held = std::max(prevHeld, prevRest - prices[i]);
            sold = prevHeld + prices[i];
            rest = std::max(prevRest, prevSold);
        }
        return std::max({0.0, sold, rest});
    }

    /**
     * 2. Portfolio Optimization via 0/1 Knapsack Dynamic Programming.
     * Maximizes expected return subject to a discrete investment budget constraint.
     * Uses dynamic budget unit quantization to keep state space bounded and accurate.
     */
    static KnapsackPortfolioResult optimizePortfolioKnapsack(
        const std::vector<KnapsackAsset>& assets,
        double budget) {
        KnapsackPortfolioResult res;
        res.budget = std::max(0.0, budget);
        if (assets.empty() || res.budget <= 0.0) {
            res.remainingBudget = res.budget;
            return res;
        }

        // Compute equal-weight baseline across all candidate assets
        double eqSlice = res.budget / static_cast<double>(assets.size());
        double eqProfit = 0.0;
        for (const auto& a : assets) {
            eqProfit += eqSlice * (a.expectedReturnPct / 100.0);
        }
        res.equalWeightAllocated = res.budget;
        res.equalWeightExpectedProfit = eqProfit;
        res.equalWeightReturnPct = (eqProfit / res.budget) * 100.0;

        // Discretize budget into at most 2000 units so DP table stays O(N * W) fast and exact
        int maxCapacityUnits = 2000;
        double unitStep = std::max(1.0, std::ceil(res.budget / static_cast<double>(maxCapacityUnits)));
        int W = static_cast<int>(std::floor(res.budget / unitStep));
        res.budgetGranularity = static_cast<int>(unitStep);

        size_t n = assets.size();
        std::vector<int> weights(n, 0);
        std::vector<double> values(n, 0.0);
        for (size_t i = 0; i < n; ++i) {
            double c = std::max(0.0, assets[i].unitCost);
            weights[i] = static_cast<int>(std::ceil(c / unitStep));
            values[i] = c * (assets[i].expectedReturnPct / 100.0);
        }

        std::vector<std::vector<double>> dp(n + 1, std::vector<double>(W + 1, 0.0));
        for (size_t i = 1; i <= n; ++i) {
            int wt = weights[i - 1];
            double val = values[i - 1];
            for (int w = 0; w <= W; ++w) {
                dp[i][w] = dp[i - 1][w];
                if (wt > 0 && wt <= w && val > 0.0) {
                    dp[i][w] = std::max(dp[i][w], dp[i - 1][w - wt] + val);
                }
            }
        }

        // Backtrack chosen assets
        int w = W;
        double allocated = 0.0;
        double expectedProfit = 0.0;
        for (size_t i = n; i >= 1; --i) {
            if (dp[i][w] > dp[i - 1][w] + 1e-9) {
                const auto& a = assets[i - 1];
                if (allocated + a.unitCost <= res.budget + 1e-6) {
                    double profit = a.unitCost * (a.expectedReturnPct / 100.0);
                    allocated += a.unitCost;
                    expectedProfit += profit;
                    res.selectedAssets.push_back(SelectedAllocation{
                        a.symbol, a.name, a.unitCost, a.expectedReturnPct, profit, 0.0
                    });
                    w -= weights[i - 1];
                    if (w < 0) w = 0;
                }
            }
        }
        std::reverse(res.selectedAssets.begin(), res.selectedAssets.end());

        res.totalAllocated = allocated;
        res.remainingBudget = std::max(0.0, res.budget - allocated);
        res.totalExpectedProfit = expectedProfit;
        res.expectedReturnPct = res.budget > 0.0 ? (expectedProfit / res.budget) * 100.0 : 0.0;
        res.outperformancePct = res.expectedReturnPct - res.equalWeightReturnPct;

        for (auto& sel : res.selectedAssets) {
            sel.weightPct = allocated > 0.0 ? (sel.cost / allocated) * 100.0 : 0.0;
        }
        return res;
    }

    /**
     * 3. Longest Increasing Subsequence (strictly increasing price trend).
     * O(n log n) patience sorting with full predecessor reconstruction.
     */
    static LISResult longestIncreasingSubsequence(
        const std::vector<double>& prices,
        const std::vector<std::string>& dates) {
        LISResult res;
        size_t n = prices.size();
        if (n == 0) return res;

        std::vector<double> tails;
        std::vector<int> tailIndices;
        std::vector<int> prev(n, -1);

        tails.reserve(n);
        tailIndices.reserve(n);

        for (size_t i = 0; i < n; ++i) {
            auto it = std::lower_bound(tails.begin(), tails.end(), prices[i]);
            size_t pos = static_cast<size_t>(std::distance(tails.begin(), it));
            if (pos > 0) {
                prev[i] = tailIndices[pos - 1];
            }
            if (it == tails.end()) {
                tails.push_back(prices[i]);
                tailIndices.push_back(static_cast<int>(i));
            } else {
                *it = prices[i];
                tailIndices[pos] = static_cast<int>(i);
            }
        }

        res.length = static_cast<int>(tails.size());
        int curr = tailIndices.back();
        while (curr != -1) {
            std::string dt = (static_cast<size_t>(curr) < dates.size()) ? dates[curr] : "";
            res.sequence.push_back(LISPoint{curr, dt, prices[curr]});
            curr = prev[curr];
        }
        std::reverse(res.sequence.begin(), res.sequence.end());
        return res;
    }
};

} // namespace algotrade
