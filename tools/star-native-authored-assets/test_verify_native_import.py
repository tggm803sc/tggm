import importlib.util
import json
import math
import os
import struct
import tempfile
import sys
import types
import unittest
from unittest import mock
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

class TestSceneImportAPI(unittest.TestCase):
    def load_importer(self, manager_class=None):
        # Load the real importer with a fake Unreal module, not the UE runtime.
        fake = types.SimpleNamespace(InterchangeManager=manager_class)
        spec = importlib.util.spec_from_file_location(
            "tgg_test_importer", Path(__file__).with_name("ImportFamilyHouse.py"))
        module = importlib.util.module_from_spec(spec)
        with mock.patch.dict(sys.modules, {"unreal": fake}):
            spec.loader.exec_module(module)
        return module

    def test_scripted_manager_is_used(self):
        manager = mock.Mock()
        manager.is_interchange_active.return_value = False
        manager_class = types.SimpleNamespace(
            get_interchange_manager_scripted=mock.Mock(return_value=manager))
        module = self.load_importer(manager_class)
        self.assertIs(module.get_scene_import_manager(), manager)
        manager_class.get_interchange_manager_scripted.assert_called_once_with()
        manager.is_interchange_active.assert_called_once_with()

    def test_old_only_api_is_rejected(self):
        old = mock.Mock()
        module = self.load_importer(types.SimpleNamespace(get_interchange_manager=old))
        with self.assertRaisesRegex(RuntimeError, "get_interchange_manager_scripted"):
            module.get_scene_import_manager()
        old.assert_not_called()

    def test_null_manager_is_rejected(self):
        module = self.load_importer(types.SimpleNamespace(
            get_interchange_manager_scripted=lambda: None))
        with self.assertRaisesRegex(RuntimeError, "unavailable"):
            module.get_scene_import_manager()

    def test_missing_scene_method_is_rejected(self):
        module = self.load_importer(types.SimpleNamespace(
            get_interchange_manager_scripted=lambda: types.SimpleNamespace(
                create_source_data=lambda path: object(), is_interchange_active=lambda: False)))
        with self.assertRaisesRegex(RuntimeError, "scene import API"):
            module.get_scene_import_manager()

    def test_active_import_is_rejected(self):
        manager = mock.Mock()
        manager.is_interchange_active.return_value = True
        module = self.load_importer(types.SimpleNamespace(
            get_interchange_manager_scripted=lambda: manager))
        with self.assertRaisesRegex(RuntimeError, "already in progress"):
            module.get_scene_import_manager()

    def test_failed_manager_gate_records_receipt_in_disposable_qa(self):
        module = self.load_importer(types.SimpleNamespace())
        run_id = "a" * 32
        with tempfile.TemporaryDirectory() as folder:
            saved = Path(folder)
            qa = saved / "TGGQA" / run_id
            qa.mkdir(parents=True)
            (qa / "ubt-build-receipt.json").write_text(
                json.dumps({"run_id": run_id, "exit_code": 0,
                            "plugin_rebuild_exit_code": 0}), encoding="utf-8")
            module.unreal.SystemLibrary = types.SimpleNamespace(get_command_line=lambda: "-TGGNativeQA")
            module.unreal.Paths = types.SimpleNamespace(
                project_saved_dir=lambda: str(saved),
                convert_relative_path_to_full=lambda path: path)
            module.unreal.EditorAssetLibrary = types.SimpleNamespace(does_directory_exist=lambda path: False)
            module.unreal.LevelEditorSubsystem = object()
            module.unreal.UnrealEditorSubsystem = object()
            module.unreal.EditorActorSubsystem = object()
            module.unreal.get_editor_subsystem = lambda kind: object()
            with mock.patch.dict(os.environ, {
                "TGG_NATIVE_IMPORT_RUN_ID": run_id,
                "TGG_NATIVE_IMPORT_CONFIRM": "isolated_qa",
            }), mock.patch.object(module, "verify", return_value={"native_import": "NOT_RUN"}), \
                    mock.patch.object(module, "import_scene") as importer:
                with self.assertRaisesRegex(RuntimeError, "get_interchange_manager_scripted"):
                    module.main()
                importer.assert_not_called()
            receipt = json.loads((qa / "native-import-receipt.json").read_text())
            self.assertEqual(receipt["native_import"], "FAILED")
            self.assertIn("get_interchange_manager_scripted", receipt["error"])
            self.assertEqual(receipt["content_root"], "/Game/TGGWorld/IsolatedImport/QA_" + run_id)

if __name__ == "__main__":
    unittest.main()
