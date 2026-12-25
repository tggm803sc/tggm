"""Prepare a uniquely named interactive copy in the separate native door QA project only."""
import hashlib, json, math
from pathlib import Path
import unreal

ROOT=Path(r"D:\TGG\NativeQA\isolated_qa\native-door-interaction-20261225").resolve()
PROJECT=ROOT/"TGGWorldReboot"
PREFIX="/Game/TGGWorld/IsolatedImport/QA_ad9001c19f7a4ea8b06acfafc2b68f1c"
SOURCE=PREFIX+"/CollisionReview_65bef25347bd4f5186249df036be5ee4/FamilyHouse_CollisionReview"
TARGET=PREFIX+"/CollisionReview_b5114074a1d04b418bed2526abe109fd/FamilyHouse_CollisionReview"
SOURCE_SHA="ebe0c10d64f6d3681d4cd6d6bc403ba203bb7b2a61248eda1dfaa01c1788ed56"
REPORT=ROOT/"door-preparation-v3.json"
def require(condition,message):
    if not condition: raise RuntimeError(message)
def path(package): return PROJECT/"Content"/(package.removeprefix("/Game/")+".umap")
def sha(file): return hashlib.sha256(file.read_bytes()).hexdigest()
def xyz(v): return (float(v.x),float(v.y),float(v.z))
def near(v, expected, tol=1): return math.dist(xyz(v),expected)<tol
def guards():
    require(Path(unreal.Paths.convert_relative_path_to_full(unreal.Paths.project_dir())).resolve()==PROJECT,"Wrong disposable project")
    require(sha(path(SOURCE))==SOURCE_SHA,"Source map drift")
    save=PROJECT/"Saved"/"SaveGames"
    require(not save.exists() or (save.is_dir() and not save.is_symlink() and not any(save.iterdir())),"Unexpected QA saves")
guards()
require(not path(TARGET).exists() and not REPORT.exists(),"Refuse existing attempt")
level=unreal.get_editor_subsystem(unreal.LevelEditorSubsystem)
world=unreal.get_editor_subsystem(unreal.UnrealEditorSubsystem)
actors=unreal.get_editor_subsystem(unreal.EditorActorSubsystem)
def active(package):
    w=world.get_editor_world()
    return w and w.get_path_name().split(".")[0]==package and not level.is_in_play_in_editor()
def tag(actor,value):
    tags=list(actor.get_editor_property("tags"))
    require(not any(str(t).startswith("TGG_QA_BedroomDoor_") for t in tags),"Unexpected existing tag")
    actor.set_editor_property("tags",tags+[unreal.Name(value)])
receipt={"schema":"tgg.house.door-preparation.v1","source":SOURCE,"target":TARGET,"status":"HOLD"}
try:
    require(not level.is_in_play_in_editor() and level.load_level(SOURCE) and active(SOURCE),"Source open failed")
    require(level.new_level_from_template(TARGET,SOURCE) and active(TARGET),"Copy failed")
    names={}
    for actor in actors.get_all_level_actors():
        label=actor.get_actor_label()
        if label in ("door-chester-player-bedroom","door-leaf-chester-player-bedroom","TGG QA Open Bedroom Door Collider"):
            require(label not in names,"Duplicate door actor")
            names[label]=actor
    require(len(names)==3,"Missing reviewed door actors")
    hinge=names["door-chester-player-bedroom"]
    leaf=names["door-leaf-chester-player-bedroom"]
    proxy=names["TGG QA Open Bedroom Door Collider"]
    require(near(hinge.get_actor_location(),(-325,-212,0)),"Hinge drift")
    require(abs(abs(hinge.get_actor_rotation().yaw)-180)<1,"Open yaw drift")
    require(near(leaf.get_actor_location(),(-413,-212,103)) and near(proxy.get_actor_location(),(-413,-212,103)),"Open panel drift")
    kids=hinge.get_attached_actors()
    receipt["hinge_parent"]=hinge.get_attach_parent_actor().get_actor_label() if hinge.get_attach_parent_actor() else None
    receipt["hinge_children"]=[x.get_actor_label() for x in kids]
    require(len(kids)==1 and leaf in kids and leaf.get_attach_parent_actor()==hinge and not proxy.get_attach_parent_actor(),"Unexpected hinge children or collider parent")
    for actor in (hinge, leaf, proxy):
        root=actor.get_editor_property('root_component')
        require(root is not None,"Missing root")
        root.set_mobility(unreal.ComponentMobility.MOVABLE)
    comp=proxy.get_component_by_class(unreal.StaticMeshComponent)
    require(comp is not None and str(comp.get_collision_profile_name())=="BlockAll" and comp.get_collision_enabled()==unreal.CollisionEnabled.QUERY_AND_PHYSICS and not comp.is_simulating_physics(),"Collider profile drift")
    keep=unreal.AttachmentRule.KEEP_WORLD
    proxy.attach_to_actor(hinge,unreal.Name("None"),keep,keep,keep,False)
    require(proxy.get_attach_parent_actor()==hinge,"Collider attach failed")
    for actor,value in ((hinge,"TGG_QA_BedroomDoor_Hinge"),(leaf,"TGG_QA_BedroomDoor_Leaf"),(proxy,"TGG_QA_BedroomDoor_Collider")):
        tag(actor,value)
    require(hinge.set_actor_rotation(unreal.Rotator(yaw=-90),False),"Close failed")
    require(near(leaf.get_actor_location(),(-325,-300,103),2) and near(proxy.get_actor_location(),(-325,-300,103),2),"Closed panel drift")
    center,extent=proxy.get_actor_bounds(False,False)
    require(near(center,(-325,-300,103),2) and near(extent,(2.75,88,103),2),"Closed collider dimensions drift")
    require(active(TARGET),"Wrong edit world before save")
    require(level.save_current_level(),"New map save failed")
    guards()
    receipt.update(status="PREPARED",target_sha=sha(path(TARGET)),closed_center=xyz(center),closed_extent=xyz(extent))
except Exception as error:
    receipt["error"]=str(error)
    raise
finally:
    guards()
    REPORT.write_text(json.dumps(receipt,indent=2),encoding="utf-8")
