from __future__ import annotations
import csv, importlib.util, io, json, os, subprocess
from pathlib import Path
from datetime import datetime, timezone

ROOT=Path.home()/".tgg_master_final"
BRIDGE_FILE=ROOT/"secure_bridge"/"tgg_secure_bridge_agent.py"
STATUS_FILE=ROOT/"reports"/"TGG_NEO_AUTO_NEXT_V139_STATUS.json"
LOCK_FILE=ROOT/"reports"/"TGG_NEO_AUTO_NEXT_V139.lock"
BUILDER_URL="http://127.0.0.1:4176/api/tgg/neo/self-repair"
BUILDER_STATUS_URL="http://127.0.0.1:4176/api/tgg/remote/status"
LOCAL_STATUS_URL="http://127.0.0.1:8766/api/local_status"
PROJECT="reels-mic-drops-ai-canary-001"
RAM_FLOOR_GB=5.25

def now_iso(): return datetime.now(timezone.utc).isoformat()

def load_bridge():
    spec=importlib.util.spec_from_file_location("tgg_secure_bridge_runtime",BRIDGE_FILE)
    if spec is None or spec.loader is None: raise RuntimeError("secure bridge import unavailable")
    mod=importlib.util.module_from_spec(spec); spec.loader.exec_module(mod); return mod

def acquire_lock():
    try:
        fd=os.open(str(LOCK_FILE),os.O_CREAT|os.O_EXCL|os.O_WRONLY)
        os.write(fd,f"{os.getpid()}\n".encode()); os.close(fd); return True
    except FileExistsError:
        try:
            age=datetime.now(timezone.utc).timestamp()-LOCK_FILE.stat().st_mtime
            if age>180: LOCK_FILE.unlink(missing_ok=True); return acquire_lock()
        except Exception: pass
        return False

def release_lock():
    try: LOCK_FILE.unlink(missing_ok=True)
    except Exception: pass

def tasklist_rows(image):
    p=subprocess.run(["tasklist","/FI",f"IMAGENAME eq {image}","/FO","CSV","/NH"],capture_output=True,text=True,timeout=10)
    rows=[]
    for row in csv.reader(io.StringIO(p.stdout)):
        if len(row)>=5 and row[0].lower()==image.lower():
            mem=int(row[4].replace(",","").replace(" K","").strip() or "0")
            rows.append({"pid":int(row[1]),"mem_mb":round(mem/1024,1)})
    return rows

def headless_pids():
    cmd="Get-CimInstance Win32_Process -Filter \"Name='chrome.exe'\" | Where-Object { $_.CommandLine -match '--headless' } | Select-Object -ExpandProperty ProcessId"
    p=subprocess.run(["powershell.exe","-NoProfile","-NonInteractive","-Command",cmd],capture_output=True,text=True,timeout=10)
    return {int(x.strip()) for x in p.stdout.splitlines() if x.strip().isdigit()}

def collect(sb,phase):
    builder=sb.requests.get(BUILDER_STATUS_URL,timeout=5).json()
    local=sb.requests.get(LOCAL_STATUS_URL,timeout=8).json()
    ram=((local.get("result") or {}).get("ram") or {})
    chrome=tasklist_rows("chrome.exe"); llama=tasklist_rows("llama-server.exe"); hp=headless_pids()
    hchrome=[x for x in chrome if x["pid"] in hp]
    ram_free=float(ram.get("free_gb") or 0)
    status="OK"
    if ram_free and ram_free<RAM_FLOOR_GB: status="WARN"
    if ram_free and ram_free<2.0: status="FAIL"
    return {
      "cycle_id":None,"phase":phase,"observed_at":now_iso(),
      "controller_version":str(builder.get("controllerVersion") or ""),
      "builder_pid":builder.get("pid"),"project_id":PROJECT,
      "cycle_state":None,"cycle_repaired":None,
      "ram_free_gb":ram.get("free_gb"),"ram_policy":ram.get("heavy_job_policy") or ram.get("mode"),
      "chrome_process_count":len(chrome),"chrome_working_set_mb":round(sum(x["mem_mb"] for x in chrome),1),
      "headless_chrome_process_count":len(hchrome),"headless_chrome_working_set_mb":round(sum(x["mem_mb"] for x in hchrome),1),
      "llama_process_count":len(llama),"llama_working_set_mb":round(sum(x["mem_mb"] for x in llama),1),
      "neo_lock_present":LOCK_FILE.exists(),"telemetry_status":status,
      "metadata":{"builder_ready":builder.get("ready"),"productionWrites":builder.get("productionWrites"),"selfRepairMode":builder.get("selfRepairMode")}
    }

def record_telemetry(sb,row):
    resp=sb.requests.post(f"{sb.BASE}/rpc/tgg_record_self_repair_telemetry_v1",headers=sb.headers(),json={"p_row":row},timeout=15)
    if resp.status_code not in (200,201,204): raise RuntimeError(f"telemetry RPC HTTP {resp.status_code}: {resp.text[:300]}")

def write_status(obj):
    STATUS_FILE.write_text(json.dumps(obj,indent=2),encoding="utf-8")
    print(json.dumps(obj,separators=(",",":")))

def main():
    if not acquire_lock():
        print(json.dumps({"ok":True,"state":"SKIPPED","reason":"cycle_already_running"})); return 0
    try:
        sb=load_bridge()
        pre=collect(sb,"pre_cycle")
        free=float(pre.get("ram_free_gb") or 0)
        meta=pre.get("metadata") or {}
        if free < RAM_FLOOR_GB:
            write_status({"ok":True,"state":"WAITING_RESOURCE","reason":"ram_floor","ram_free_gb":free,"required_gb":RAM_FLOOR_GB,"observed_at":now_iso()})
            return 0
        if pre.get("headless_chrome_process_count")!=0 or pre.get("llama_process_count")!=1 or meta.get("productionWrites") is not False or meta.get("selfRepairMode")!="canary_only":
            write_status({"ok":True,"state":"WAITING_INTEGRITY","reason":"preflight_boundary","pre":pre,"observed_at":now_iso()})
            return 0

        r=sb.requests.get(BUILDER_URL,timeout=100); body=r.json()
        if body.get("schema")!="TGG_NEO_SELF_REPAIR_CYCLE_V1" or body.get("project_id")!=PROJECT:
            raise RuntimeError("NEO cycle boundary mismatch")
        ingest=sb.requests.post(f"{sb.BASE}/rpc/tgg_ingest_neo_cycle_v1",headers=sb.headers(),json={"p_cycle":body},timeout=20)
        if ingest.status_code not in (200,201,204): raise RuntimeError(f"cycle ingest HTTP {ingest.status_code}: {ingest.text[:300]}")

        cycle_id=body.get("cycle_id")
        pre["cycle_id"]=cycle_id; pre["cycle_state"]="PRE"; pre["cycle_repaired"]=body.get("repaired"); record_telemetry(sb,pre)
        post=collect(sb,"post_cycle"); post["cycle_id"]=cycle_id; post["cycle_state"]=body.get("state"); post["cycle_repaired"]=body.get("repaired"); record_telemetry(sb,post)
        status={"ok":body.get("state")=="COMPLETE","state":body.get("state"),"cycle_id":cycle_id,"repaired":body.get("repaired"),"iterations":len(body.get("iterations") or []),"pre":pre,"post":post,"observed_at":now_iso()}
        write_status(status); return 0 if status["ok"] else 2
    except Exception as e:
        fail={"ok":False,"state":"FAILED","error":str(e),"observed_at":now_iso()}; write_status(fail); return 3
    finally: release_lock()

if __name__=="__main__": raise SystemExit(main())
