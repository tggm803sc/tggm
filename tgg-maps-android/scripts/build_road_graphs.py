#!/usr/bin/env python3
"""Build compact offline road graphs for TGG Maps 2027 from OpenStreetMap.

Data source: OpenStreetMap contributors (ODbL), fetched through the public
Overpass API. Free, open data and open tools only.

Output format (.graph, text, one record per line):
  TGGGRAPH 1
  {"region":..., "name":..., "generated":..., "center":[lat,lon],
   "radius_m":..., "source":"OpenStreetMap contributors (ODbL)",
   "classes":[...], "names":[...]}
  <lat>,<lon>                                  one node per line
  E <u> <v> <lengthM> <speedLimitKph> <classIdx> <flags> <lanes> <nameIdx> <refIdx>

flags bits: 1 oneway forward, 2 oneway reverse, 4 toll, 8 car, 16 foot,
32 bike, 64 truck.

Usage:
  python3 scripts/build_road_graphs.py [--raw-dir DIR] [--out DIR] [--only chester]
"""
import argparse
import json
import math
import os
import re
import subprocess
import sys
import time

REGIONS = {
    "chester": ("Chester County", 34.7049, -81.2143, 5000),
    "rockhill": ("Rock Hill", 34.9300, -81.0300, 5000),
    "fortmill": ("Fort Mill", 35.0300, -80.9400, 4500),
    "charlotte": ("Charlotte", 35.2270, -80.8400, 4000),
}
CLASSES = [
    "motorway", "trunk", "primary", "secondary", "tertiary",
    "residential", "unclassified", "living_street",
    "motorway_link", "trunk_link", "primary_link", "secondary_link",
    "tertiary_link",
]
DEFAULT_SPEED_KPH = {
    "motorway": 105, "trunk": 90, "primary": 65, "secondary": 55,
    "tertiary": 50, "residential": 35, "unclassified": 40,
    "living_street": 15, "motorway_link": 60, "trunk_link": 50,
    "primary_link": 45, "secondary_link": 40, "tertiary_link": 35,
}
CLASS_RE = "^(" + "|".join(CLASSES) + ")$"
UA = "TGG-Maps-2027/1.0 (Android research; local test)"


def haversine(a, b):
    r = 6371000.0
    lat1, lon1 = math.radians(a[0]), math.radians(a[1])
    lat2, lon2 = math.radians(b[0]), math.radians(b[1])
    dlat = lat2 - lat1
    dlon = lon2 - lon1
    h = math.sin(dlat / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin(dlon / 2) ** 2
    return 2 * r * math.asin(math.sqrt(min(1.0, max(0.0, h))))


def parse_speed(tags):
    raw = str(tags.get("maxspeed", "")).strip().lower()
    if not raw:
        return 0
    if "mph" in raw:
        m = re.search(r"(\d+(?:\.\d+)?)", raw)
        if m:
            return int(round(float(m.group(1)) * 1.60934))
        return 0
    m = re.search(r"^(\d+(?:\.\d+)?)", raw)
    if m:
        val = float(m.group(1))
        if 3 <= val <= 160:
            return int(round(val))
    return 0


def parse_lanes(tags):
    raw = str(tags.get("lanes", "")).strip()
    m = re.search(r"(\d+)", raw)
    if not m:
        return 0
    n = int(m.group(1))
    return n if n <= 8 else 0


def fetch_region(raw_dir, rid, lat, lon, radius):
    os.makedirs(raw_dir, exist_ok=True)
    path = os.path.join(raw_dir, f"raw_{rid}.json")
    if os.path.exists(path) and os.path.getsize(path) > 1000:
        return path
    query = f'[out:json][timeout:90];way["highway"~"{CLASS_RE}"](around:{radius},{lat},{lon});out tags geom;'
    last = "unknown"
    for host in (
        "https://overpass-api.de/api/interpreter",
        "https://overpass.private.coffee/api/interpreter",
        "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
    ):
        for attempt in range(2):
            proc = subprocess.run(
                [
                    "curl", "-sS", "-m", "180", "-A", UA, "-H", "Accept: application/json",
                    "--data-urlencode", f"data={query}", host, "-o", path,
                    "-w", "%{http_code}",
                ],
                capture_output=True, text=True,
            )
            code = proc.stdout.strip()
            if code == "200":
                time.sleep(2)
                return path
            last = f"{host} HTTP {code} {proc.stderr.strip()}"
            time.sleep(5)
    raise RuntimeError(f"Overpass failed for {rid}: {last}")


def build_region(rid, raw_path, out_dir):
    name, clat, clon, radius = REGIONS[rid]
    data = json.load(open(raw_path, encoding="utf-8"))
    ways = data.get("elements", [])
    node_index = {}
    nodes = []
    names = []
    name_index = {}
    edges = []
    edge_keys = set()
    skipped = 0

    def node_id(pt):
        key = (round(pt["lat"], 6), round(pt["lon"], 6))
        idx = node_index.get(key)
        if idx is None:
            idx = len(nodes)
            node_index[key] = idx
            nodes.append(key)
        return idx

    def intern(table, index, value):
        value = value.strip()
        if not value:
            return -1
        if value not in index:
            index[value] = len(table)
            table.append(value)
        return index[value]

    for way in ways:
        tags = way.get("tags", {})
        geom = way.get("geometry") or []
        if len(geom) < 2:
            skipped += 1
            continue
        hw = tags.get("highway", "")
        if hw not in DEFAULT_SPEED_KPH:
            skipped += 1
            continue
        class_idx = CLASSES.index(hw)
        maxspeed = parse_speed(tags) or DEFAULT_SPEED_KPH[hw]
        lanes = parse_lanes(tags)
        highway_use = tags.get("highway", "")
        oneway_tag = str(tags.get("oneway", "")).strip().lower()
        oneway = 0
        if oneway_tag in ("yes", "true", "1"):
            oneway = 1
        elif oneway_tag in ("-1", "reverse"):
            oneway = -1
        elif hw in ("motorway", "motorway_link") or str(tags.get("junction", "")).lower() in ("roundabout", "circular"):
            oneway = 1
        toll = str(tags.get("toll", "")).strip().lower() in ("yes", "true", "1")
        hgv = str(tags.get("hgv", "")).strip().lower()
        access = str(tags.get("access", "")).strip().lower()
        car_ok = access not in ("no", "private")
        foot_ok = hw not in ("motorway", "trunk", "motorway_link", "trunk_link") and not (
            str(tags.get("foot", "")).strip().lower() in ("no", "private")
        )
        bike_ok = hw not in ("motorway", "motorway_link") and not (
            str(tags.get("bicycle", "")).strip().lower() in ("no", "private")
        )
        truck_ok = car_ok and hgv not in ("no", "private")
        if not car_ok and not foot_ok and not bike_ok:
            skipped += 1
            continue
        flags = 0
        if oneway == 1:
            flags |= 1
        elif oneway == -1:
            flags |= 2
        if toll:
            flags |= 4
        if car_ok:
            flags |= 8
        if foot_ok:
            flags |= 16
        if bike_ok:
            flags |= 32
        if truck_ok:
            flags |= 64
        name_idx = intern(names, name_index, str(tags.get("name", "")))
        ref_idx = intern(names, name_index, str(tags.get("ref", "")))
        prev = None
        for pt in geom:
            idx = node_id(pt)
            if prev is not None and idx != prev:
                a = nodes[prev]
                b = nodes[idx]
                if oneway != -1:
                    key = (prev, idx, name_idx, class_idx)
                    if key not in edge_keys:
                        edge_keys.add(key)
                        edges.append((prev, idx, round(haversine(a, b), 1), maxspeed, class_idx, flags, lanes, name_idx, ref_idx))
                if oneway != 1:
                    key = (idx, prev, name_idx, class_idx)
                    if key not in edge_keys:
                        edge_keys.add(key)
                        edges.append((idx, prev, round(haversine(a, b), 1), maxspeed, class_idx, flags, lanes, name_idx, ref_idx))
            prev = idx

    os.makedirs(out_dir, exist_ok=True)
    out_path = os.path.join(out_dir, f"{rid}.graph")
    meta = {
        "region": rid,
        "name": name,
        "generated": time.strftime("%Y-%m-%d"),
        "center": [clat, clon],
        "radius_m": radius,
        "source": "OpenStreetMap contributors (ODbL), Overpass API",
        "classes": CLASSES,
        "names": names,
    }
    with open(out_path, "w", encoding="utf-8") as f:
        f.write("TGGGRAPH 1\n")
        f.write(json.dumps(meta, separators=(",", ":"), ensure_ascii=False) + "\n")
        for lat, lon in nodes:
            f.write(f"{lat:.6f},{lon:.6f}\n")
        for e in edges:
            f.write("E %d %d %.1f %d %d %d %d %d %d\n" % e)
    size = os.path.getsize(out_path)
    print(f"{rid}: ways={len(ways)} nodes={len(nodes)} edges={len(edges)} names={len(names)} skipped_ways={skipped} bytes={size}")
    return size


def main():
    here = os.path.dirname(os.path.abspath(__file__))
    default_out = os.path.normpath(os.path.join(here, "..", "offline-graphs"))
    ap = argparse.ArgumentParser()
    ap.add_argument("--raw-dir", default="/tmp/tgg-raw-graphs")
    ap.add_argument("--out", default=default_out)
    ap.add_argument("--only", default=None)
    args = ap.parse_args()
    total = 0
    for rid in REGIONS:
        if args.only and rid != args.only:
            continue
        name, lat, lon, radius = REGIONS[rid]
        raw = fetch_region(args.raw_dir, rid, lat, lon, radius)
        total += build_region(rid, raw, args.out)
    print(f"total bytes={total}")


if __name__ == "__main__":
    sys.exit(main())
