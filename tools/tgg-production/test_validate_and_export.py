"""No Blender required for input guard regression tests."""
import importlib.util
import pathlib
import sys
import tempfile
import types
import unittest

# Only exercise early rejection paths without touching bpy.
sys.modules.setdefault("bpy", types.ModuleType("bpy"))
spec = importlib.util.spec_from_file_location(
    "validate_and_export_tgg", pathlib.Path(__file__).with_name("validate_and_export_tgg.py"))
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)

class GuardTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = pathlib.Path(self.tmp.name)
        self.manifest = pathlib.Path(__file__).parents[2] / "assets" / "manifest.v1.json"
        self.source = self.root / "chester-family-house.glb"
        self.source.write_bytes(b"not the original")
        self.args = types.SimpleNamespace(
            run_id="a"*32, qa_root=self.root / "isolated_qa",
            manifest=self.manifest, asset_id="chester-family-house", source=self.source)

    def test_non_qa_path(self):
        self.args.qa_root = self.root / "live"
        with self.assertRaisesRegex(RuntimeError, "isolated_qa"):
            module.run(self.args)
        self.assertFalse(self.args.qa_root.exists())

    def test_save_ancestor(self):
        self.args.qa_root = self.root / "saves" / "isolated_qa"
        with self.assertRaisesRegex(RuntimeError, "save paths"):
            module.run(self.args)
        self.assertFalse(self.args.qa_root.exists())

    def test_bad_run_id(self):
        self.args.run_id = "../other"
        with self.assertRaisesRegex(RuntimeError, "Run ID"):
            module.run(self.args)

    def test_wrong_source_hash(self):
        with self.assertRaisesRegex(RuntimeError, "digest mismatch"):
            module.run(self.args)
        self.assertFalse(self.args.qa_root.exists())

    def test_missing_source(self):
        self.args.asset_id = "world-collide"
        with self.assertRaisesRegex(RuntimeError, "No original source"):
            module.run(self.args)

    def test_redirected_root(self):
        self.args.qa_root.symlink_to(self.root, target_is_directory=True)
        with self.assertRaisesRegex(RuntimeError, "Redirected path"):
            module.run(self.args)

if __name__ == "__main__":
    unittest.main()
