#pragma once

#include <algorithm>
#include <limits>
#include <stdexcept>
#include <vector>

namespace algotrade {

struct SegmentNode {
    double sum = 0.0;
    double minVal = std::numeric_limits<double>::infinity();
    double maxVal = -std::numeric_limits<double>::infinity();
};

/**
 * SegmentTree supporting O(log n) Range Sum, Range Minimum, Range Maximum,
 * and Point Updates over historical stock price series.
 */
class SegmentTree {
public:
    SegmentTree() = default;

    explicit SegmentTree(const std::vector<double>& values) : n_(values.size()) {
        if (n_ == 0) return;
        tree_.resize(4 * n_);
        build(values, 1, 0, n_ - 1);
    }

    size_t size() const { return n_; }
    bool empty() const { return n_ == 0; }

    void updatePoint(size_t index, double newValue) {
        if (n_ == 0 || index >= n_) {
            throw std::out_of_range("SegmentTree point update index out of range");
        }
        updateInternal(1, 0, n_ - 1, index, newValue);
    }

    SegmentNode queryRange(size_t left, size_t right) const {
        if (n_ == 0 || left > right || right >= n_) {
            throw std::out_of_range("SegmentTree query range out of bounds");
        }
        return queryInternal(1, 0, n_ - 1, left, right);
    }

    double querySum(size_t left, size_t right) const {
        return queryRange(left, right).sum;
    }

    double queryMin(size_t left, size_t right) const {
        return queryRange(left, right).minVal;
    }

    double queryMax(size_t left, size_t right) const {
        return queryRange(left, right).maxVal;
    }

private:
    size_t n_ = 0;
    std::vector<SegmentNode> tree_;

    static SegmentNode combine(const SegmentNode& a, const SegmentNode& b) {
        return SegmentNode{
            a.sum + b.sum,
            std::min(a.minVal, b.minVal),
            std::max(a.maxVal, b.maxVal)
        };
    }

    void build(const std::vector<double>& values, size_t node, size_t start, size_t end) {
        if (start == end) {
            tree_[node] = SegmentNode{values[start], values[start], values[start]};
            return;
        }
        size_t mid = start + (end - start) / 2;
        build(values, node * 2, start, mid);
        build(values, node * 2 + 1, mid + 1, end);
        tree_[node] = combine(tree_[node * 2], tree_[node * 2 + 1]);
    }

    void updateInternal(size_t node, size_t start, size_t end, size_t idx, double val) {
        if (start == end) {
            tree_[node] = SegmentNode{val, val, val};
            return;
        }
        size_t mid = start + (end - start) / 2;
        if (idx <= mid) {
            updateInternal(node * 2, start, mid, idx, val);
        } else {
            updateInternal(node * 2 + 1, mid + 1, end, idx, val);
        }
        tree_[node] = combine(tree_[node * 2], tree_[node * 2 + 1]);
    }

    SegmentNode queryInternal(size_t node, size_t start, size_t end, size_t l, size_t r) const {
        if (r < start || end < l) {
            return SegmentNode{};
        }
        if (l <= start && end <= r) {
            return tree_[node];
        }
        size_t mid = start + (end - start) / 2;
        SegmentNode leftRes = queryInternal(node * 2, start, mid, l, r);
        SegmentNode rightRes = queryInternal(node * 2 + 1, mid + 1, end, l, r);
        return combine(leftRes, rightRes);
    }
};

} // namespace algotrade
