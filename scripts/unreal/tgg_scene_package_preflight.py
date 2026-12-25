"""Review-only scene-package preflight; deliberately NO Unreal mutations.

Runs from ordinary Python 3 or calls preflight_in_editor from Unreal Python.
It cannot construct an editor actor, load a level, import an asset, save a map,
or clear a project. SHA-256 is an integrity check, not an authorization.
"""
import argparse
import hashlib
import json
import math
from pathlib import Path
import re

RUN_ID = re.compile(r"[0-9a-f]{32}")
SHA = re.compile(r"[0-9a-f]{64}")
MAX_PACKAGE = 128 * 1024
HOLDS = ["NO_PHYSICAL_WALL_OR_FLOOR_TILE_DATA", "NATIVE_ASSET_BINDINGS_UNVERIFIED", "NATIVE_COORDINATE_AND_GAMEPLAY_PARITY_UNVERIFIED"]
PKG_FIELDS = {"schema", "review_only", "lot_unit", "blueprint_format", "coordinate_basis", "budget", "bounds_cm", "furnishing_zones", "whole_unit_finishes", "floor_tiles", "wall_segments", "actors", "holds"}


def require(condition, why):
    if not condition:
        raise ValueError(why)


def number(value):
    return type(value) in (int, float) and math.isfinite(value)


def read_json(path, limit):
    require(path.is_file() and not path.is_symlink() and path.stat().st_size <= limit, "Missing or oversized regular JSON file")
    raw = path.read_bytes()
    def unique_pairs(pairs):
        result = {}
        for key, value in pairs:
            require(key not in result, "Duplicate JSON key")
            result[key] = value
        return result
    return raw, json.loads(raw, object_pairs_hook=unique_pairs, parse_constant=lambda _: (_ for _ in ()).throw(ValueError("Non-finite JSON")))


def preflight(package, receipt, project, run_id, expected_sha256, target_map, *, confirm):
    require(confirm == "isolated_review_no_write", "Explicit review-only confirmation required")
    require(bool(RUN_ID.fullmatch(run_id)) and bool(SHA.fullmatch(expected_sha256)), "Invalid run ID or independently supplied SHA")
    require(all(Path(p).is_absolute() for p in (package, receipt, project)), "Explicit absolute paths required")
    project = Path(project)
    name = f"TGGSceneReview_{run_id}"
    require(project.name == name + ".uproject" and project.parent.name == name, "Only named disposable review project allowed")
    require(project.is_file() and project.resolve() == project and not project.is_symlink(), "Project must resolve exactly to selected disposable file")
    root = project.parent
    marker = root / ".tgg-scene-review.json"
    require(marker.is_file() and not marker.is_symlink(), "Missing explicit disposable review marker")
    _, mark = read_json(marker, 4096)
    require(mark == {"schema": "tgg.scene.review.target.v1", "run_id": run_id, "purpose": "review-only"}, "Disposable project marker mismatch")
    # Reject already populated game content and existing saves. Preflight never
    # traverses a production project or writes/creates a target.
    content = root / "Content"
    require(not content.is_symlink() and content.is_dir() and not any(content.iterdir()), "Disposable Content must be empty")
    require(not (root / "Saved").exists() and not (root / "Saved").is_symlink(), "Existing Saved directory forbidden")
    expected_map = f"/Game/TGGSceneReview/Review_{run_id}"
    require(target_map == expected_map, "Target must be the explicit new review map")
    require(not (content / "TGGSceneReview" / f"Review_{run_id}.umap").exists(), "Target map already exists")
    raw, data = read_json(Path(package), MAX_PACKAGE)
    _, proof = read_json(Path(receipt), 4096)
    actual = hashlib.sha256(raw).hexdigest()
    require(actual == expected_sha256 and proof == {"schema": "tgg.scene.package.receipt.v1", "sha256": actual, "bytes": len(raw), "review_only": True}, "Scene hash or receipt mismatch")
    require(type(data) is dict and set(data) == PKG_FIELDS and data["schema"] == "tgg.scene.package.v1" and data["review_only"] is True, "Unexpected scene schema")
    require(data["blueprint_format"] in ("tgg.room-blueprint.v1", "tgg.room-blueprint.v2") and isinstance(data["lot_unit"], str) and len(data["lot_unit"]) <= 100, "Invalid source blueprint")
    require(data["coordinate_basis"] == "browser_X_Yup_Z_metres_to_UE_X_Zup_Y_centimetres_yaw_negative" and data["holds"] == HOLDS and data["floor_tiles"] == [], "Unexpected or executable scene geometry")
    budget = data["budget"]
    require(type(budget) is dict and set(budget) == {"kind","starting","catalog_total","remaining"} and budget["kind"] == "disposable_fresh_purchase_estimate", "Invalid budget metadata")
    require(all(type(budget[k]) is int and 0 <= budget[k] <= 100000000 for k in ("starting","catalog_total","remaining")) and budget["starting"] - budget["catalog_total"] == budget["remaining"], "Invalid disposable budget arithmetic")
    def vec(v):
        return type(v) is list and len(v) == 3 and all(number(n) for n in v)

    bounds = data["bounds_cm"]
    require(type(bounds) is dict and set(bounds) == {"min", "max"} and vec(bounds["min"]) and vec(bounds["max"]), "Invalid lot bounds")
    low, high = bounds["min"], bounds["max"]
    require(low[2] == high[2] == 0 and all(-100000 <= low[i] < high[i] <= 100000 for i in (0, 1)), "Lot footprint bounds invalid")
    zones = data["furnishing_zones"]
    require(type(zones) is list and 1 <= len(zones) <= 32 and all(type(z) is dict and set(z) == {"id","min_cm","max_cm"} for z in zones), "Invalid furnishing zones")
    for zone in zones:
        require(type(zone["id"]) is str and 1 <= len(zone["id"]) <= 100 and vec(zone["min_cm"]) and vec(zone["max_cm"]), "Invalid zone identity/bounds")
        require(zone["min_cm"][2] == zone["max_cm"][2] == 0 and all(low[i] <= zone["min_cm"][i] < zone["max_cm"][i] <= high[i] for i in (0, 1)), "Zone outside lot footprint")
    require(len(set(z["id"] for z in zones)) == len(zones), "Duplicate furnishing zone")
    finishes = data["whole_unit_finishes"]
    require(type(finishes) is dict and set(finishes) == {"wall","floor"} and finishes["wall"] in ("original","limestone","sage","brick","plum","warm-white") and finishes["floor"] in ("original","oak","carpet","tile","charcoal-carpet","pattern-tile"), "Invalid finish metadata")
    actors = data["actors"]
    require(type(actors) is list and len(actors) <= 8, "Invalid actor count")
    for idx, actor in enumerate(actors, 1):
        require(type(actor) is dict and set(actor) == {"actor_id","item_id","swatch_id","source_mapping","native_asset_path","native_status","transform","dimensions_cm"}, "Unexpected actor fields")
        require(actor["actor_id"] == f"furnishing-{idx:03d}" and actor["native_asset_path"] is None and actor["native_status"] == "HOLD_NO_VERIFIED_NATIVE_ITEM_BINDING", "Unknown/unsafe native asset binding")
        require(all(type(actor[k]) is str and 1 <= len(actor[k]) <= 128 for k in ("item_id","swatch_id")), "Invalid source identity")
        require(actor["source_mapping"] == {"kind":"tgg_authored_procedural","renderer":"makeFurnitureVisual","catalog_id":actor["item_id"],"source_module":"world/src/world/game/apartment-furniture.js"}, "Unknown source mapping")
        trans = actor["transform"]
        require(type(trans) is dict and set(trans) == {"location_cm","rotation_deg","scale"} and vec(trans["scale"]) and trans["scale"] == [1,1,1], "Invalid actor transform")
        require(all(type(v) is list and len(v) == 3 and all(number(n) for n in v) for v in (trans["location_cm"], trans["rotation_deg"], actor["dimensions_cm"])) and all(n > 0 for n in actor["dimensions_cm"]), "Invalid transform numbers")
        require(all(low[i] <= trans["location_cm"][i] <= high[i] for i in (0, 1)), "Actor is outside lot bounds")
        require(trans["rotation_deg"][0] == trans["rotation_deg"][2] == 0 and -360 < trans["rotation_deg"][1] <= 0, "Unexpected rotation")
    edges=data["wall_segments"]
    require(type(edges) is list and len(edges)<=256 and all(type(e) is dict and set(e)=={"a_cm","b_cm","kind"} and e["kind"]=="review_edge_not_physical_wall" for e in edges), "Wall evidence must remain review-only")
    require(all(type(e[k]) is list and len(e[k])==3 and all(number(n) for n in e[k]) and e[k][2]==0 for e in edges for k in ("a_cm","b_cm")), "Invalid edge points")
    seen = set()
    for e in edges:
        a,b=e["a_cm"],e["b_cm"]
        require(((a[0]==b[0]) and (a[1]<b[1])) or ((a[1]==b[1]) and (a[0]<b[0])), "Noncanonical review edge")
        require(all(low[i] <= p[i] <= high[i] for p in (a,b) for i in (0,1)), "Review edge outside lot bounds")
        key=(tuple(a),tuple(b))
        require(key not in seen, "Duplicate review edge")
        seen.add(key)
    return {"schema":"tgg.scene.preflight.v1","status":"HOLD_NO_NATIVE_IMPORT","sha256":actual,"actor_count":len(actors),"review_edge_count":len(edges),"target_map":target_map,"mutations":0,"native_editor_launched":False}


def preflight_in_editor(package, receipt, project, run_id, expected_sha256, target_map, *, confirm):
    """A read-only optional UE context check, never called by the CLI or CI."""
    import unreal
    current = Path(unreal.Paths.convert_relative_path_to_full(unreal.Paths.get_project_file_path())).resolve()
    require(current == Path(project).resolve(), "Current editor is not the explicitly selected disposable project")
    return preflight(package, receipt, project, run_id, expected_sha256, target_map, confirm=confirm)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    for arg in ("package","receipt","project","run-id","expected-sha256","target-map","confirm"):
        parser.add_argument("--"+arg, required=True)
    args = parser.parse_args()
    print(json.dumps(preflight(args.package,args.receipt,args.project,args.run_id,args.expected_sha256,args.target_map,confirm=args.confirm), sort_keys=True))
