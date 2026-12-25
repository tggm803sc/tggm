import copy
import json
import pathlib
import tempfile
import unittest
from unittest.mock import patch

from split_jordan_seat_clips import (
    CLIPS, SOURCE_SHA, TEXTURE_WARNING, ReviewError, validate_receipt,
    prepare_paths, sha256_file, main,
)

HERE = pathlib.Path(__file__).resolve().parent
FIXTURE = HERE.parent / "qa" / "jordan-seat-clips-review.json"


class SeatClipContractTests(unittest.TestCase):
    def setUp(self):
        self.fixture = json.loads(FIXTURE.read_text(encoding="utf-8"))

    def test_observed_exact_four_reimports(self):
        self.assertIs(validate_receipt(self.fixture), self.fixture)
        self.assertEqual(self.fixture["source_sha256"], SOURCE_SHA)
        self.assertEqual(len(self.fixture["clips"]), 4)
        self.assertEqual([row["frame_count"] for row in self.fixture["clips"]], [36,20,46,51])
        self.assertEqual([row["reimport_action"] for row in self.fixture["clips"]], ["Animation.001","Animation.002","Animation.003","Animation.004"])
        self.assertEqual(self.fixture["observed_texture_warning"], TEXTURE_WARNING)

    def rejected(self, mutator):
        data = copy.deepcopy(self.fixture)
        mutator(data)
        with self.assertRaises(ReviewError):
            validate_receipt(data)

    def test_wrong_hash_or_native_claim_or_texture_caveat(self):
        self.rejected(lambda d:d.update(source_sha256="0"*64))
        for key in ("native_unreal_verified","remote_prop_bound","physical_seating_verified","material_texture_fidelity_verified"):
            self.rejected(lambda d,k=key:d.update({k:True}))
        self.rejected(lambda d:d.update(hold_loop_requires_runtime=False))
        self.rejected(lambda d:d.update(observed_texture_warning=""))

    def test_clip_mapping_ranges_and_hashes(self):
        self.rejected(lambda d:d["clips"][0].update(file="Stand.glb"))
        self.rejected(lambda d:d["clips"][1].update(source_frames=[1,20]))
        self.rejected(lambda d:d["clips"][2].update(frame_count=45))
        self.rejected(lambda d:d["clips"][3].update(sha256=d["clips"][0]["sha256"]))
        self.rejected(lambda d:d["clips"][0].update(reimport_range=[1,2]))

    def test_skeleton_and_motion_guards(self):
        self.rejected(lambda d:d["clips"][0].update(bones=51))
        self.rejected(lambda d:d["clips"][1].update(parts=6))
        self.rejected(lambda d:d["clips"][2].update(reimport_pass=False))
        self.rejected(lambda d:d["clips"][1]["checks"][1]["Hips"].__setitem__(2,.8))
        self.rejected(lambda d:d["clips"][2]["checks"][1]["RightHand"].__setitem__(2,.66))
        self.rejected(lambda d:d["clips"][3]["checks"][-1]["Hips"].__setitem__(2,.61))
        self.rejected(lambda d:d["clips"][0]["checks"][1]["LeftFoot"].__setitem__(2,float("nan")))
        self.rejected(lambda d:d["clips"][1]["checks"][0]["RightHand"].__setitem__(0,4))

    def test_bad_source_and_existing_output_refused_no_writes(self):
        with tempfile.TemporaryDirectory() as temp:
            root=pathlib.Path(temp)
            src=root/"source.glb"
            src.write_bytes(b"NOT THE APPROVED SOURCE")
            before=sha256_file(src)
            new=root/"unused"
            with self.assertRaises(ReviewError):
                prepare_paths(src,new)
            self.assertFalse(new.exists())
            self.assertEqual(sha256_file(src),before)
            mocked=patch("split_jordan_seat_clips.sha256_file",return_value=SOURCE_SHA)
            with mocked:
                valid_src, valid_out=prepare_paths(src,new)
                self.assertEqual(valid_src,src.resolve())
                self.assertEqual(valid_out,new.resolve())
                self.assertFalse(new.exists())
                with self.assertRaises(ReviewError):
                    prepare_paths(src,root)
                with self.assertRaises(ReviewError):
                    prepare_paths(src,root/"not-created"/"child")
            self.assertEqual(sha256_file(src),before)

    def test_requires_explicit_cli_args(self):
        with self.assertRaises(ReviewError):
            main(["script"])
        with self.assertRaises(ReviewError):
            main(["script","--","source"])

if __name__ == "__main__":
    unittest.main()
