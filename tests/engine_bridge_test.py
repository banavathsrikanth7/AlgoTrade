import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from backend.app.engine_bridge import invoke_cpp_engine


class TestPythonCppEngineBridge(unittest.TestCase):
    def setUp(self):
        self.prices = [
            {"date": f"2025-01-{d:02d}", "open": p, "high": p + 2, "low": p - 1, "close": p, "volume": 100000}
            for d, p in enumerate([100, 102, 101, 105, 110, 108, 115, 112, 120, 125], start=1)
        ]

    def test_segment_tree_and_point_update(self):
        res = invoke_cpp_engine({
            "command": "segment_query",
            "prices": self.prices,
            "left": 2,
            "right": 7,
        })
        self.assertEqual(res["count"], 6)
        self.assertAlmostEqual(res["rangeMin"], 101.0)
        self.assertAlmostEqual(res["rangeMax"], 115.0)

    def test_dp_stock_buy_sell_and_lis(self):
        res = invoke_cpp_engine({
            "command": "dp_analysis",
            "prices": self.prices,
            "k": 2,
            "transactionFee": 1.0,
        })
        self.assertAlmostEqual(res["oneTransaction"]["maxProfit"], 25.0)
        self.assertGreaterEqual(res["unlimitedTransactions"]["maxProfit"], 25.0)
        self.assertGreaterEqual(res["longestIncreasingSubsequence"]["length"], 6)

    def test_knapsack_optimizer(self):
        res = invoke_cpp_engine({
            "command": "portfolio_optimize",
            "budget": 10000,
            "assets": [
                {"symbol": "A", "name": "Asset A", "unitCost": 6000, "expectedReturnPct": 10, "volatility": 15},
                {"symbol": "B", "name": "Asset B", "unitCost": 5000, "expectedReturnPct": 18, "volatility": 20},
                {"symbol": "C", "name": "Asset C", "unitCost": 5000, "expectedReturnPct": 14, "volatility": 18},
            ],
        })
        self.assertAlmostEqual(res["totalAllocated"], 10000.0)
        self.assertEqual(len(res["selectedAssets"]), 2)

    def test_invalid_command_raises_value_error(self):
        with self.assertRaises(ValueError):
            invoke_cpp_engine({"command": "unknown_op"})


if __name__ == "__main__":
    unittest.main()
