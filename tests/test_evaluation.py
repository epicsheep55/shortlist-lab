import unittest

from .evaluate import PAIRS, measures, wins


class RegressionGates(unittest.TestCase):
    def test_extraction_quality_on_synthetic_examples(self):
        precision, recall, f1, _ = measures()
        self.assertGreaterEqual(min(precision, recall), 0.90)
        self.assertGreater(f1, measures(False)[2])

    def test_rank_order_on_synthetic_pairs(self):
        self.assertEqual(wins(), len(PAIRS))
