import unittest,tempfile,pathlib
from native_seat_tv_preflight import load_plan,pinned_file,check_inputs
class PreflightTests(unittest.TestCase):
    def test_observed_source_mapping_and_holds(self):
        p=load_plan()
        self.assertEqual([x["frames"] for x in p["clips"]],[36,20,46,51])
        self.assertEqual([x["channel"] for x in p["stations"]],[3,4,5,6])
        self.assertFalse(p["native_verified"])
        self.assertEqual(len(p["holds"]),6)
    def test_missing_inputs_hold(self):
        with tempfile.TemporaryDirectory() as d:
            with self.assertRaises(ValueError): check_inputs(d,d)
    def test_bad_hash_and_redirect_hold(self):
        with tempfile.TemporaryDirectory() as d:
            p=pathlib.Path(d);(p/"fake.glb").write_bytes(b"not reviewed")
            with self.assertRaises(ValueError): pinned_file(p,"fake.glb","0"*64)
            (p/"redirect.glb").symlink_to(p/"fake.glb")
            with self.assertRaises(ValueError): pinned_file(p,"redirect.glb","0"*64)
            with self.assertRaises(ValueError): pinned_file(p,"../fake.glb","0"*64)
if __name__=="__main__": unittest.main()
