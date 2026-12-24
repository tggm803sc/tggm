import json
import math
import os
import struct
import tempfile
import unittest
from pathlib import Path
from verify_native_import import COMMIT, inspect_glb, spawn_reference, verify

def layout():
    return {"schema": 1, "commit": COMMIT, "units": "metres",
            "axes": {"x": "east", "y": "up", "z": "south"},
            "spawn": {"x": -5.6, "z": -3, "heading": math.pi / 2},
            "bounds": {"minX": -9, "maxX": 15, "minZ": -12, "maxZ": 30}}

def glb(doc):
    contents = json.dumps(doc).encode()
    contents += b" " * (-len(contents) % 4)
    return struct.pack("<4sIIII", b"glTF", 2, 20+len(contents), len(contents), 0x4E4F534A) + contents

def scene():
    return {"asset": {"version": "2.0"}, "scenes": [{"nodes": [0]}],
            "nodes": [{"name": "root", "children": [1]}, {"mesh": 0, "translation": [1, 2, 3]}],
            "meshes": [{}]}

class TestPreflight(unittest.TestCase):
    def inspect(self, data):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "example.glb"
            path.write_bytes(data)
            return inspect_glb(path)

    def test_spawn_no_guessed_y(self):
        result = spawn_reference(layout())
        self.assertEqual((result["x_cm"], result["y_cm"], result["yaw_deg"]), (300, -560, 90))
        self.assertIsNone(result["z_cm"])

    def test_wrong_axes(self):
        doc = layout()
        doc["axes"]["y"] = "south"
        with self.assertRaises(ValueError):
            spawn_reference(doc)

    def test_wrong_spawn_field(self):
        doc = layout()
        doc["player_spawn"] = doc.pop("spawn")
        with self.assertRaises(KeyError):
            spawn_reference(doc)

    def test_nonfinite_spawn(self):
        doc = layout()
        doc["spawn"]["heading"] = float("nan")
        with self.assertRaises(ValueError):
            spawn_reference(doc)

    def test_out_of_bounds(self):
        doc = layout()
        doc["spawn"]["x"] = 99
        with self.assertRaises(ValueError):
            spawn_reference(doc)

    def test_valid_hierarchy(self):
        result = self.inspect(glb(scene()))
        self.assertEqual((result["nodes"], result["mesh_instances"], result["transformed_nodes"]), (2, 1, 1))

    def test_cycle(self):
        doc = scene()
        doc["nodes"][1]["children"] = [0]
        with self.assertRaises(ValueError):
            self.inspect(glb(doc))

    def test_external_resource(self):
        doc = scene()
        doc["images"] = [{"uri": "external.png"}]
        with self.assertRaises(ValueError):
            self.inspect(glb(doc))

    def test_bad_transform(self):
        doc = scene()
        doc["nodes"][1]["translation"] = [1, 2]
        with self.assertRaises(ValueError):
            self.inspect(glb(doc))

    def test_bad_header(self):
        with self.assertRaises(ValueError):
            self.inspect(b"not glb")

    def test_wrong_hash(self):
        with tempfile.TemporaryDirectory() as tmp:
            (Path(tmp) / "chester-family-house.glb").write_bytes(b"not original")
            with self.assertRaisesRegex(ValueError, "SHA-256 mismatch"):
                verify(tmp)

    @unittest.skipUnless(os.environ.get("TGG_AUTHORED_ARTIFACT_DIR"), "original export not supplied")
    def test_original_export(self):
        result = verify(os.environ["TGG_AUTHORED_ARTIFACT_DIR"])
        self.assertEqual(result["house"]["nodes"], 223)
        self.assertEqual(result["car"]["nodes"], 224)
        self.assertEqual(result["native_import"], "NOT_RUN")

if __name__ == "__main__":
    unittest.main()
