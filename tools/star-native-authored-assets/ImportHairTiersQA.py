import unreal,os,hashlib,json,uuid
from pathlib import Path
root=Path(os.environ["TGG_MPFb_QA_ROOT"]).resolve()
batch=os.environ["TGG_HAIR_BATCH_RUN"];assert len(batch)==32 and all(c in "0123456789abcdef" for c in batch)
assert "TGGNativeQA" in unreal.SystemLibrary.get_command_line()
configs={
 "Jordan":{"high":("jordan-motion-hair-v2/Jordan-hair-review.glb","28155ee1cd1b65e036b01d3d9f447b96fc49120d43896e227f511169ccd2cac3"),"low":("jordan-hair-lod-review-v1/Jordan-hair-low.glb","430b8813d7e7ed7e272207111cfba86fd8e76761a061efbeae785920e165d557")},
 "Ray":{"high":("ray-motion-hair-v2/Ray-hair-review.glb","9460d9da5adc50a28bb75c9b552293542915477b49c45998d564e08f89611670"),"low":("ray-hair-lod-review-v1/Ray-hair-low.glb","08b691032087e3f22815ae0a870e3bbf3c2527a97e09c6a2d84d3a159954d83d")},
 "Denise":{"high":("denise-motion-hair-v2/Denise-hair-review.glb","4226fe70e19b52bdccd0cd4bce287bc225fb366db9fe9dd7adb309a548066ebe"),"low":("denise-hair-lod-review-v1/Denise-hair-low.glb","c5d66c9611d267028388031ccc9eb8a13bfe0716e1e007f5e2f873b93cc6fd8e")},
 "Nia":{"high":("nia-motion-coil-updo-v3/Nia-coil-high.glb","390c40dd8c42e59579371ebfecb28ec5a48fb7c3bdb326d001d11d1461805f29"),"low":("nia-hair-lod-review-v1/Nia-hair-low.glb","d9d323f673e38ac4e3b52ee7c065550a5fc7bf7c6f7e8d6208e6161a9ff7bf94")}
}
manager=unreal.InterchangeManager.get_interchange_manager_scripted()
summary=[]
for name,tiers in configs.items():
 for tier,(relative,expected) in tiers.items():
  src=root/relative;assert hashlib.sha256(src.read_bytes()).hexdigest()==expected,(name,tier)
  run=uuid.uuid4().hex
  dest="/Game/TGGWorld/IsolatedImport/"+name+"Hair"+tier.capitalize()+"_"+run
  assert not unreal.EditorAssetLibrary.does_directory_exist(dest)
  source=unreal.InterchangeManager.create_source_data(str(src))
  params=unreal.ImportAssetParameters();params.is_automated=True;params.replace_existing=False
  assert manager.import_asset(dest,source,params),(name,tier,"Interchange failed")
  paths=unreal.EditorAssetLibrary.list_assets(dest,recursive=True,include_folder=False)
  assets=[{"path":path,"class":a.get_class().get_name()} for path in paths if (a:=unreal.EditorAssetLibrary.load_asset(path))]
  skeletal=[x["path"] for x in assets if x["class"]=="SkeletalMesh"];animations=[x["path"] for x in assets if x["class"]=="AnimSequence"]
  assert len(skeletal)==7 and len(animations)==1,(name,tier,len(skeletal),len(animations))
  assert unreal.EditorAssetLibrary.save_directory(dest,only_if_is_dirty=False,recursive=True)
  entry={"name":name,"tier":tier,"source_sha256":expected,"asset_destination":dest,"skeletal":skeletal,"animation":animations[0],"textures":sum(x["class"]=="Texture2D" for x in assets),"total_assets":len(assets)}
  summary.append(entry);(root/("hair-import-batch-"+batch+".json")).write_text(json.dumps(summary,indent=2),encoding="utf8")
  unreal.log("TGG_HAIR_IMPORT_OK "+name+" "+tier+" "+run)
assert len(summary)==8
