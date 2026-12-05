#pragma once

#include <algorithm>
#include <cmath>
#include <limits>
#include <numeric>
#include <queue>
#include <stack>
#include <stdexcept>
#include <string>
#include <unordered_map>
#include <vector>

namespace algotrade {

/**
 * Disjoint Set Union (Union-Find) with path compression and union by rank.
 */
class DisjointSetUnion {
public:
    explicit DisjointSetUnion(size_t n) : parent_(n), rank_(n, 0), components_(n) {
        std::iota(parent_.begin(), parent_.end(), 0);
    }

    size_t find(size_t x) {
        if (parent_[x] != x) {
            parent_[x] = find(parent_[x]);
        }
        return parent_[x];
    }

    bool unite(size_t a, size_t b) {
        size_t ra = find(a);
        size_t rb = find(b);
        if (ra == rb) return false;
        if (rank_[ra] < rank_[rb]) std::swap(ra, rb);
        parent_[rb] = ra;
        if (rank_[ra] == rank_[rb]) rank_[ra]++;
        components_--;
        return true;
    }

    size_t componentCount() const { return components_; }

private:
    std::vector<size_t> parent_;
    std::vector<int> rank_;
    size_t components_;
};

struct GraphEdge {
    std::string source;
    std::string target;
    double correlation = 0.0;
    double distance = 0.0; // Mantegna distance: sqrt(2 * (1 - rho))
};

struct ShortestPathResult {
    bool reachable = false;
    double totalDistance = 0.0;
    std::vector<std::string> path;
};

struct MSTResult {
    double totalDistance = 0.0;
    std::vector<GraphEdge> edges;
};

/**
 * StockGraph represents an undirected weighted financial correlation network
 * using an adjacency list.
 *
 * Edge weight transformation (Mantegna ultrametric distance):
 *   d(u, v) = sqrt(2 * (1 - rho(u, v)))
 * where rho in [-1, 1] is the Pearson correlation of daily log/simple returns.
 * Higher correlation yields a smaller distance (range [0, 2]), ensuring non-negative
 * edge weights required by Dijkstra's shortest-path algorithm and MST clustering.
 */
class StockGraph {
public:
    void addNode(const std::string& symbol) {
        if (symbolToIndex_.find(symbol) == symbolToIndex_.end()) {
            size_t idx = indexToSymbol_.size();
            symbolToIndex_[symbol] = idx;
            indexToSymbol_.push_back(symbol);
            adj_.emplace_back();
        }
    }

    void addEdge(const std::string& u, const std::string& v, double correlation) {
        addNode(u);
        addNode(v);
        double clamped = std::clamp(correlation, -1.0, 1.0);
        double dist = std::sqrt(std::max(0.0, 2.0 * (1.0 - clamped)));
        size_t ui = symbolToIndex_[u];
        size_t vi = symbolToIndex_[v];
        if (ui == vi) return;

        adj_[ui].push_back({vi, clamped, dist});
        adj_[vi].push_back({ui, clamped, dist});
        edges_.push_back(GraphEdge{u, v, clamped, dist});
    }

    static double pearsonCorrelation(const std::vector<double>& x, const std::vector<double>& y) {
        size_t n = std::min(x.size(), y.size());
        if (n < 2) return 0.0;

        double meanX = 0.0, meanY = 0.0;
        for (size_t i = 0; i < n; ++i) {
            meanX += x[i];
            meanY += y[i];
        }
        meanX /= static_cast<double>(n);
        meanY /= static_cast<double>(n);

        double num = 0.0, denX = 0.0, denY = 0.0;
        for (size_t i = 0; i < n; ++i) {
            double dx = x[i] - meanX;
            double dy = y[i] - meanY;
            num += dx * dy;
            denX += dx * dx;
            denY += dy * dy;
        }
        double denom = std::sqrt(denX * denY);
        if (denom <= 1e-12) return 0.0;
        return std::clamp(num / denom, -1.0, 1.0);
    }

    static StockGraph buildFromReturnSeries(
        const std::vector<std::string>& symbols,
        const std::vector<std::vector<double>>& dailyReturns,
        double correlationThreshold) {
        StockGraph g;
        for (const auto& s : symbols) g.addNode(s);
        size_t n = symbols.size();
        for (size_t i = 0; i < n; ++i) {
            for (size_t j = i + 1; j < n; ++j) {
                double corr = pearsonCorrelation(dailyReturns[i], dailyReturns[j]);
                if (corr >= correlationThreshold) {
                    g.addEdge(symbols[i], symbols[j], corr);
                }
            }
        }
        return g;
    }

    size_t nodeCount() const { return indexToSymbol_.size(); }
    const std::vector<std::string>& nodes() const { return indexToSymbol_; }
    const std::vector<GraphEdge>& edges() const { return edges_; }

    /**
     * Breadth-First Search traversal starting from startSymbol.
     */
    std::vector<std::string> bfs(const std::string& startSymbol) const {
        auto it = symbolToIndex_.find(startSymbol);
        if (it == symbolToIndex_.end()) return {};

        std::vector<bool> visited(indexToSymbol_.size(), false);
        std::queue<size_t> q;
        std::vector<std::string> order;

        visited[it->second] = true;
        q.push(it->second);
        while (!q.empty()) {
            size_t curr = q.front();
            q.pop();
            order.push_back(indexToSymbol_[curr]);
            for (const auto& nb : adj_[curr]) {
                if (!visited[nb.to]) {
                    visited[nb.to] = true;
                    q.push(nb.to);
                }
            }
        }
        return order;
    }

    /**
     * Depth-First Search traversal starting from startSymbol.
     */
    std::vector<std::string> dfs(const std::string& startSymbol) const {
        auto it = symbolToIndex_.find(startSymbol);
        if (it == symbolToIndex_.end()) return {};

        std::vector<bool> visited(indexToSymbol_.size(), false);
        std::vector<std::string> order;
        dfsHelper(it->second, visited, order);
        return order;
    }

    /**
     * Connected components using Disjoint Set Union.
     */
    std::vector<std::vector<std::string>> connectedComponents() const {
        size_t n = indexToSymbol_.size();
        DisjointSetUnion dsu(n);
        for (size_t u = 0; u < n; ++u) {
            for (const auto& nb : adj_[u]) {
                dsu.unite(u, nb.to);
            }
        }
        std::unordered_map<size_t, std::vector<std::string>> groups;
        for (size_t i = 0; i < n; ++i) {
            groups[dsu.find(i)].push_back(indexToSymbol_[i]);
        }
        std::vector<std::vector<std::string>> result;
        result.reserve(groups.size());
        for (auto& [root, members] : groups) {
            std::sort(members.begin(), members.end());
            result.push_back(std::move(members));
        }
        std::sort(result.begin(), result.end(),
                  [](const auto& a, const auto& b) {
                      if (a.size() != b.size()) return a.size() > b.size();
                      return a < b;
                  });
        return result;
    }

    /**
     * Dijkstra's Shortest Path using non-negative Mantegna distance weights.
     */
    ShortestPathResult dijkstraShortestPath(const std::string& srcSymbol,
                                            const std::string& dstSymbol) const {
        ShortestPathResult res;
        auto srcIt = symbolToIndex_.find(srcSymbol);
        auto dstIt = symbolToIndex_.find(dstSymbol);
        if (srcIt == symbolToIndex_.end() || dstIt == symbolToIndex_.end()) {
            return res;
        }

        size_t n = indexToSymbol_.size();
        size_t src = srcIt->second;
        size_t dst = dstIt->second;

        constexpr double INF = std::numeric_limits<double>::infinity();
        std::vector<double> dist(n, INF);
        std::vector<int> prev(n, -1);

        using PQItem = std::pair<double, size_t>;
        std::priority_queue<PQItem, std::vector<PQItem>, std::greater<PQItem>> pq;
        dist[src] = 0.0;
        pq.push({0.0, src});

        while (!pq.empty()) {
            auto [d, u] = pq.top();
            pq.pop();
            if (d > dist[u] + 1e-12) continue;
            if (u == dst) break;

            for (const auto& nb : adj_[u]) {
                double nd = d + nb.distance;
                if (nd + 1e-12 < dist[nb.to]) {
                    dist[nb.to] = nd;
                    prev[nb.to] = static_cast<int>(u);
                    pq.push({nd, nb.to});
                }
            }
        }

        if (!std::isfinite(dist[dst])) {
            return res;
        }

        res.reachable = true;
        res.totalDistance = dist[dst];
        for (int curr = static_cast<int>(dst); curr != -1; curr = prev[curr]) {
            res.path.push_back(indexToSymbol_[curr]);
        }
        std::reverse(res.path.begin(), res.path.end());
        return res;
    }

    /**
     * Kruskal's Minimum Spanning Tree (or Minimum Spanning Forest if disconnected)
     * powered by DisjointSetUnion.
     */
    MSTResult kruskalMST() const {
        MSTResult res;
        size_t n = indexToSymbol_.size();
        if (n == 0) return res;

        std::vector<GraphEdge> sortedEdges = edges_;
        std::sort(sortedEdges.begin(), sortedEdges.end(),
                  [](const GraphEdge& a, const GraphEdge& b) {
                      if (std::abs(a.distance - b.distance) > 1e-12) {
                          return a.distance < b.distance;
                      }
                      return a.source < b.source;
                  });

        DisjointSetUnion dsu(n);
        for (const auto& edge : sortedEdges) {
            size_t u = symbolToIndex_.at(edge.source);
            size_t v = symbolToIndex_.at(edge.target);
            if (dsu.unite(u, v)) {
                res.edges.push_back(edge);
                res.totalDistance += edge.distance;
            }
        }
        return res;
    }

private:
    struct Neighbor {
        size_t to;
        double correlation;
        double distance;
    };

    std::unordered_map<std::string, size_t> symbolToIndex_;
    std::vector<std::string> indexToSymbol_;
    std::vector<std::vector<Neighbor>> adj_;
    std::vector<GraphEdge> edges_;

    void dfsHelper(size_t u, std::vector<bool>& visited, std::vector<std::string>& order) const {
        visited[u] = true;
        order.push_back(indexToSymbol_[u]);
        for (const auto& nb : adj_[u]) {
            if (!visited[nb.to]) {
                dfsHelper(nb.to, visited, order);
            }
        }
    }
};

} // namespace algotrade
