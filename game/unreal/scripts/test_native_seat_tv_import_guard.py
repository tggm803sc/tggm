import tempfile,pathlib,unittest,hashlib
from native_seat_tv_import_guard import guard_run,asset_record,validate_selection,ROOT
RUN="a"*32
class Guards(unittest.TestCase):
    def setup(self,d):
        project=pathlib.Path(d)/("SeatRemoteReview_"+RUN);project.mkdir();(project/(".tgg-seat-review-"+RUN)).write_text(RUN)
        ns=ROOT+"SeatRemoteReview_"+RUN+"/";return project,ns
    def test_wrong_map_confirmation_project_and_existing_output_hold(self):
        with tempfile.TemporaryDirectory() as d:
            p,ns=self.setup(d);world=ns+"Map/SeatRemoteReview.SeatRemoteReview"
            for consent,expected,map_path in [("wrong",p,world),("import_disposable_seat_tv_only",p.parent,world),("import_disposable_seat_tv_only",p,"/Game/FamilyHouse.FamilyHouse")]:
                with self.assertRaises(ValueError): guard_run(RUN,consent,p,expected,map_path)
            out=p/"Content"/ns[len("/Game/"):]/"Imported";out.mkdir(parents=True)
            with self.assertRaises(ValueError): guard_run(RUN,"import_disposable_seat_tv_only",p,p,world)
    def test_path_hash_redirect_and_fabricated_mapping_hold(self):
        with tempfile.TemporaryDirectory() as d:
            p,ns=self.setup(d)
            fake={"path":ns+"Binding/Selected.Selected","sha256":"0"*64}
            with self.assertRaises(ValueError): asset_record(p,ns,fake)
            f=p/"Content"/ns[len("/Game/"):]/"Binding"/"Selected.uasset";f.parent.mkdir(parents=True);f.write_bytes(b"synthetic not a UE asset")
            with self.assertRaises(ValueError): asset_record(p,ns,fake)
            with self.assertRaises(ValueError): asset_record(p,ns,{"path":"/Game/Existing/Live.Live","sha256":hashlib.sha256(f.read_bytes()).hexdigest()})
            with self.assertRaises(ValueError): validate_selection(p,ns,{"schema":"fake","skeleton":fake,"parts":[fake]*7,"animation_pipeline":fake,"audio_pipeline":fake})
if __name__=="__main__":unittest.main()
