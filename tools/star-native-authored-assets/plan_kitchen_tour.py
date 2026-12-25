"""Offline authored-footprint preflight only; not a native collision proof."""
import argparse, hashlib, json, math
from pathlib import Path

EXPECTED_SHA="60618f410b03df47b798049a5b6c5c6386427bf4a3b0ebcad21cb3cbd5b5bd4b"
ROUTE=[(-160,180),(-160,160),(170,160),(430,160),(430,300),(430,550),(120,550),(-160,550),(-160,180)]
ROOMS={"hall","living","kitchen"}
RADIUS_CM=42.0
CLEARANCE_CM=5.0
SAMPLE_CM=5.0
# Authored door: hinge (300,102,0), measured closed yaw 90°, leaf center (300,160,103),
# half extents (2.75,58,103). Proposed yaw 0° rotates it into the kitchen.
OPEN_PANEL={"tag":"planned-open-kitchen-door","id":"door","minX":3.0,"maxX":4.16,"minZ":0.9925,"maxZ":1.0475}

def run(path):
    data=path.read_bytes()
    sha=hashlib.sha256(data).hexdigest()
    if sha!=EXPECTED_SHA:
        raise ValueError("Authored layout hash mismatch")
    layout=json.loads(data)
    rooms=[r for r in layout["rooms"] if r["id"] in ROOMS]
    if {r["id"] for r in rooms}!=ROOMS:
        raise ValueError("Missing route room")
    boxes=[]
    for c in layout["colliders"]+[OPEN_PANEL]:
        x0,x1,y0,y1=[float(c[k])*100 for k in ("minX","maxX","minZ","maxZ")]
        if not all(math.isfinite(v) for v in (x0,x1,y0,y1)) or x1<x0 or y1<y0:
            raise ValueError("Invalid collider footprint")
        boxes.append((x0,x1,y0,y1,str(c.get("tag")),str(c.get("id"))))
    result=[]
    for a,b in zip(ROUTE,ROUTE[1:]):
        length=math.dist(a,b);n=max(1,math.ceil(length/SAMPLE_CM));best=(math.inf,"")
        inside=True
        for k in range(n+1):
            t=k/n;x=a[0]+(b[0]-a[0])*t;y=a[1]+(b[1]-a[1])*t
            inside &= any(r["minX"]*100<=x<=r["maxX"]*100 and r["minZ"]*100<=y<=r["maxZ"]*100 for r in rooms)
            for x0,x1,y0,y1,tag,cid in boxes:
                d=math.hypot(max(x0-x,0,x-x1),max(y0-y,0,y-y1))
                if d<best[0]:best=(d,tag+" "+cid)
        guaranteed=best[0]-length/(2*n) # distance-to-box is 1-Lipschitz
        result.append({"from_cm":a,"to_cm":b,"sampled_min_clearance_cm":round(best[0],3),"conservative_min_clearance_cm":round(guaranteed,3),"nearest":best[1],"inside_authored_floor_footprint":inside,"candidate_pass":inside and guaranteed>=RADIUS_CM+CLEARANCE_CM})
    return {"schema":"tgg.native.kitchen-tour-plan.v1","status":"FOOTPRINT_CANDIDATE" if all(x["candidate_pass"] for x in result) else "HOLD","layout_sha256":sha,"rooms":sorted(ROOMS),"proposed_open_panel":OPEN_PANEL,"segments":result,"native_engine_verified":False,"requires":["new isolated copy of current tour map","verify and rotate kitchen leaf to yaw 0","make matching movable or fixed BlockAll collision proxy; verify actual actor bounds","add missing kitchen furniture collision proxies or avoid all authored footprints","actual floor and capsule sweeps and visible repeated play"]}

if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("layout",type=Path)
    args=parser.parse_args()
    result=run(args.layout)
    print(json.dumps(result,indent=2))
    raise SystemExit(0 if result["status"]=="FOOTPRINT_CANDIDATE" else 1)
