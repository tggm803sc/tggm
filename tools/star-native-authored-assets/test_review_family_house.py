"""Pure bounds tests; not Unreal rendering tests."""
import unittest
from ReviewFamilyHouse import ROOMS, light_plan

class LightPlanTests(unittest.TestCase):
    def setUp(self):
        self.floors = {r: ((0, 0, 0), (250, 300, 5)) for r in ROOMS}
    def test_all_named_rooms(self):
        self.assertEqual([r["room"] for r in light_plan(self.floors, 260)], list(ROOMS))
    def test_height_and_radius(self):
        for spec in light_plan(self.floors, 260):
            self.assertEqual(spec["location"][2], 215)
            self.assertGreaterEqual(spec["radius"], 250)
            self.assertLessEqual(spec["radius"], 900)
    def test_ceiling_too_low(self):
        with self.assertRaises(RuntimeError): light_plan(self.floors, 100)
    def test_ceiling_too_high(self):
        with self.assertRaises(RuntimeError): light_plan(self.floors, 700)
    def test_nonfinite_ceiling(self):
        with self.assertRaises(RuntimeError): light_plan(self.floors, float("nan"))
    def test_bad_scale(self):
        self.floors["bedroom"] = ((0, 0, 0), (2, 250, 5))
        with self.assertRaises(RuntimeError): light_plan(self.floors, 260)
    def test_missing_floor(self):
        del self.floors["bedroom"]
        with self.assertRaises(KeyError): light_plan(self.floors, 260)
    def test_nonfinite_floor(self):
        self.floors["bedroom"] = ((float("inf"), 0, 0), (250, 250, 5))
        with self.assertRaises(RuntimeError): light_plan(self.floors, 260)

if __name__ == "__main__": unittest.main()
