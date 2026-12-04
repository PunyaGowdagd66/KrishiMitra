import unittest
import math
import re


def clean_text(raw: str) -> str:
    text = raw.replace("\r\n", "\n")
    text = re.sub(r"[^\S\n]+", " ", text)
    return re.sub(r"\n{3,}", "\n\n", text).strip()


def compute_embedding(text: str, dims: int = 64):
    vec = [0.0] * dims
    tokens = [t for t in re.sub(r"[^a-z0-9\s]", " ", text.lower()).split() if len(t) > 2]
    for tok in tokens:
        h = 2166136261
        for ch in tok:
            h ^= ord(ch)
            h = (h * 16777619) & 0xFFFFFFFF
        vec[h % dims] += 1.0 if (h & 1) == 0 else -1.0
    norm = math.sqrt(sum(v * v for v in vec)) or 1.0
    return [round(v / norm, 5) for v in vec]


def estimate_revenue(acres: float, qtl_per_acre: float, price_inr: float, cost_per_acre: float):
    total_yield = round(acres * qtl_per_acre, 2)
    gross = round(total_yield * price_inr)
    cost = round(acres * cost_per_acre)
    return {"total_yield": total_yield, "gross": gross, "net": gross - cost}


class TestKrishiMitraCore(unittest.TestCase):
    def test_clean_text_strips_extra_whitespace(self):
        self.assertEqual(clean_text("Paddy   crop\r\n\r\n\r\nhealth"), "Paddy crop\n\nhealth")

    def test_embedding_is_unit_normalized(self):
        vec = compute_embedding("rice nitrogen deficiency leaf yellowing")
        mag = math.sqrt(sum(v * v for v in vec))
        self.assertAlmostEqual(mag, 1.0, places=3)

    def test_revenue_estimator_inr(self):
        res = estimate_revenue(3.0, 22.0, 2500.0, 15000.0)
        self.assertEqual(res["total_yield"], 66.0)
        self.assertEqual(res["gross"], 165000)
        self.assertEqual(res["net"], 120000)


if __name__ == "__main__":
    unittest.main()
