/**
 * pybind11 native binding for AlgoTrade C++20 Engine.
 * Built automatically when CMake finds pybind11.
 * When pybind11 is unavailable, the Python/Node backends invoke the compiled
 * `algotrade_engine` binary via subprocess JSON IPC with identical semantics.
 */
#include <pybind11/pybind11.h>
#include <pybind11/stl.h>

#include "algotrade/backtest_engine.hpp"
#include "algotrade/dynamic_programming.hpp"
#include "algotrade/graph.hpp"
#include "algotrade/segment_tree.hpp"

namespace py = pybind11;
using namespace algotrade;

PYBIND11_MODULE(algotrade_py, m) {
    m.doc() = "AlgoTrade C++20 Algorithmic Trading & DSA Engine";

    py::class_<SegmentTree>(m, "SegmentTree")
        .def(py::init<const std::vector<double>&>())
        .def("query_sum", &SegmentTree::querySum)
        .def("query_min", &SegmentTree::queryMin)
        .def("query_max", &SegmentTree::queryMax)
        .def("update_point", &SegmentTree::updatePoint)
        .def("size", &SegmentTree::size);

    py::class_<BuySellResult>(m, "BuySellResult")
        .def_readonly("max_profit", &BuySellResult::maxProfit);

    m.def("max_profit_one_tx", &DynamicProgrammingAnalyzer::maxProfitOneTransaction);
    m.def("max_profit_unlimited", &DynamicProgrammingAnalyzer::maxProfitUnlimited);
    m.def("max_profit_at_most_k", &DynamicProgrammingAnalyzer::maxProfitAtMostK);
    m.def("max_profit_with_fee", &DynamicProgrammingAnalyzer::maxProfitWithFee);
    m.def("max_profit_with_cooldown", &DynamicProgrammingAnalyzer::maxProfitWithCooldown);
    m.def("pearson_correlation", &StockGraph::pearsonCorrelation);
}
