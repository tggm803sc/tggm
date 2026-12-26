import json
import tempfile
import unittest
from pathlib import Path
from build_road_graphs import parse_speed, build_region

class GraphBuilderTests(unittest.TestCase):
    def test_only_explicit_simple_speed_tags(self):
        for tag, expected in [("", 0), ("50", 50), ("35 mph", 56), ("70 km/h", 70),
                              ("50;70", 0), ("30 @ (school)", 0), ("999 mph", 0), ("signals", 0)]:
            with self.subTest(tag=tag):
                self.assertEqual(parse_speed({"maxspeed": tag}), expected)

    def test_fixture_graph_preserves_unknown_speed_as_zero(self):
        ways = [
            {"tags": {"highway": "residential", "name": "Unknown"}, "geometry": [{"lat": 34.70, "lon": -81.21}, {"lat": 34.701, "lon": -81.21}]},
            {"tags": {"highway": "residential", "name": "Posted", "maxspeed": "35 mph"}, "geometry": [{"lat": 34.701, "lon": -81.21}, {"lat": 34.702, "lon": -81.21}]},
        ]
        with tempfile.TemporaryDirectory() as tmp:
            raw = Path(tmp) / "raw.json"
            raw.write_text(json.dumps({"elements": ways}), encoding="utf-8")
            build_region("chester", str(raw), tmp)
            lines = (Path(tmp) / "chester.graph").read_text(encoding="utf-8").splitlines()
            self.assertEqual(json.loads(lines[1])["speed_limit_semantics"], "posted_osm_only")
            edges = [line.split() for line in lines if line.startswith("E ")]
            self.assertEqual(sorted(int(edge[4]) for edge in edges), [0, 0, 56, 56])

if __name__ == "__main__":
    unittest.main()
