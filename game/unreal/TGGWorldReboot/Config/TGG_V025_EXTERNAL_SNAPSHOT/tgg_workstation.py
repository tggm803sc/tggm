from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from urllib.request import urlopen, Request
import json, os, subprocess, time, ctypes
CREATE_NO_WINDOW = getattr(subprocess, "CREATE_NO_WINDOW", 0)
def _run_hidden(args, **kwargs):
    kwargs.setdefault("creationflags", CREATE_NO_WINDOW)
    return subprocess.run(args, **kwargs)

try:
    from tgg_evidence_resolver import resolve_question, sweep_queue
except Exception:
    def resolve_question(prompt):
        return None
    def sweep_queue():
        return {"status":"LOCAL_RESOLVER_OPTIONAL","message":"TGG evidence resolver module not installed; core actions remain available."}

ROOT = r"C:\Users\mjaco\.tgg_master_final"
WEB = os.path.join(ROOT, "workstation")
ACTIVITY_LOG = os.path.join(ROOT,"reports","TGG_NEO_ACTIVITY.jsonl")
GAME = r"C:\Users\mjaco\.tgg_master_final\workstation\TGG_WORLD_SAFE_LAUNCH.cmd"
GAME_EXE = r"C:\Users\mjaco\Documents\Unreal Projects\TGGWorld\Saved\StagedBuilds\Windows\TGGWorld\Binaries\Win64\TGGWorld.exe"
GAME_ROOT = r"C:\Users\mjaco\Documents\Unreal Projects\TGGWorld\Saved\StagedBuilds\Windows"
GAME_LOG = r"C:\Users\mjaco\Documents\Unreal Projects\TGGWorld\Saved\StagedBuilds\Windows\TGGWorld\Saved\Logs\TGGWorld.log"
GAME_BUILD_PS = os.path.join(WEB,"TGG_WORLD_SAFE_BUILD.ps1")
GAME_BUILD_STATE = os.path.join(ROOT,"reports","TGG_WORLD_BROWSER_BUILD.json")
GAME_BUILD_LOG = os.path.join(ROOT,"reports","TGG_WORLD_BROWSER_BUILD.log")
TGG_BROWSER_LAUNCHER = os.path.join(ROOT,"tgg_browser","START_TGG_BROWSER.cmd")
TGG_BROWSER_APP = os.path.join(ROOT,"tgg_browser_app")
TGG_BROWSER_ELECTRON = os.path.join(TGG_BROWSER_APP,"node_modules","electron","dist","electron.exe")
TGG_BROWSER_HOME = "http://127.0.0.1:8766/tgg_browser.html"
TGG_BROWSER_CERT = os.path.join(ROOT,"reports","TGG_BROWSER_V4_OFFICIAL_CERTIFICATE.json")
VIDEO = r"http://127.0.0.1:8188"
COMFY_ROOT = r"C:\Users\mjaco\Downloads\TGG_4060_LOW_VRAM_AUTO_RECOVERY_V2\TGG_4060_LOW_VRAM_V2\runtime\ComfyUI"
COMFY_PY = r"C:\Users\mjaco\Downloads\TGG_4060_LOW_VRAM_AUTO_RECOVERY_V2\TGG_4060_LOW_VRAM_V2\runtime\venv\Scripts\python.exe"
COMFY_MAIN = os.path.join(COMFY_ROOT,"main.py")
COMFY_LOG = r"C:\Users\mjaco\Downloads\TGG_4060_LOW_VRAM_AUTO_RECOVERY_V2\TGG_4060_LOW_VRAM_V2\logs\comfy_browser_control.log"
CREATOR_STUDIO = r"http://127.0.0.1:8899"
DEVICE_INTAKE = r"http://127.0.0.1:8794"
TGG_SITE = r"http://127.0.0.1:8877"
LIVE_VIEWER = r"http://127.0.0.1:8790"
LLM = "http://127.0.0.1:11435"
CORE = os.path.join(ROOT,"ai_runtime","CHECK_TGG_CORE.cmd")
SUMMARY = os.path.join(ROOT,"betalab","release","R11_UE58_COMPAT_PLAYABLE","FINAL_VERIFICATION_SUMMARY.txt")
CHECKPOINT = os.path.join(ROOT,"reports","TGG_MASTER_CHECKPOINT_VERIFIED.json")
RECEIPT_INDEX = os.path.join(ROOT,"reports","TGG_RECEIPT_INDEX.json")
EVIDENCE_PACK = os.path.join(ROOT,"betalab","certified","TGG_R11_UE58_EVIDENCE_PACK_20261003.zip")
POOL_STATE = r"C:\Users\mjaco\Downloads\TGG_4060_LOW_VRAM_AUTO_RECOVERY_V2\TGG_4060_LOW_VRAM_V2\TGG_POOL_28_STATE.json"
POOL_QC = r"C:\Users\mjaco\Downloads\THE_POOL_V20_QC\TGG_POOL_V20_IDENTITY_LIPSYNC_GATE_2026-10-03.txt"
LTX_LOG = r"C:\Users\mjaco\Downloads\TGG_VISUAL_AI_V1\LTX_W71_DOWNLOAD.log"
GATES = os.path.join(ROOT,"ai_runtime","tgg_i2v","TGG_4GATE_LIVE_STATE.json")
FALLBACK_CERT = os.path.join(ROOT,"reports","TGG_FINAL_4GATE_CERTIFICATE.json")
LTXV2B_STATE = os.path.join(ROOT,"reports","TGG_LTXV2B_AUTO_PROMOTE_STATE.json")
MASTER_STATUS = os.path.join(ROOT,"reports","TGG_MASTER_FINAL_STATUS.json")
AUTOPILOT_PS = os.path.join(WEB,"TGG_NEO_AUTOPILOT.ps1")
AUTOPILOT_STATE = os.path.join(ROOT,"reports","TGG_NEO_AUTOPILOT_STATE.json")
AUTOPILOT_PID = os.path.join(ROOT,"reports","TGG_NEO_AUTOPILOT.pid")
AUTO_CYCLE_PS = os.path.join(WEB,"TGG_NEO_AUTO_CYCLE.ps1")
AUTO_CYCLE_PID = os.path.join(ROOT,"reports","TGG_NEO_AUTO_CYCLE.pid")
AUTO_CYCLE_STATE = os.path.join(ROOT,"reports","TGG_NEO_AUTO_CYCLE_STATE.json")
RAM_PS = os.path.join(ROOT,"ai_runtime","TGG_RAM_MANAGER.ps1")
RAM_STATE = os.path.join(ROOT,"reports","TGG_RAM_STATE.json")
RAM_PID = os.path.join(ROOT,"reports","TGG_RAM_MANAGER.pid")
CONTROL_REFRESH_PS = os.path.join(ROOT,"ai_runtime","TGG_CONTROL_REFRESH.ps1")
CONTROL_REFRESH_STATE = os.path.join(ROOT,"reports","TGG_CONTROL_REFRESH.json")
UNFINISHED_STATE = os.path.join(ROOT,"reports","TGG_UNFINISHED_WORK_SCAN.json")
GAME_ANALYSIS = os.path.join(ROOT,"reports","TGG_DATA_ANALYSIS_GAME.json")
GAME_CERTIFICATE = os.path.join(ROOT,"reports","TGG_FINAL_RUNTIME_CERTIFICATE.json")
POOL_QC_DECISIONS = os.path.join(ROOT,"reports","TGG_POOL_V21B_AUDIO_QC.json")
KERNEL_STATE = os.path.join(ROOT,"reports","TGG_OS_KERNEL_STATE.json")
CONTINUOUS_STATE = os.path.join(ROOT,"reports","TGG_CONTINUOUS_JOB_ENGINE_STATE.json")
CONTINUOUS_QUEUE = os.path.join(ROOT,"reports","TGG_CONTINUOUS_JOB_QUEUE.json")
CONTINUOUS_WATCHDOG = os.path.join(ROOT,"reports","TGG_CONTINUOUS_JOB_WATCHDOG.json")
DURABLE_CHECKPOINT = os.path.join(ROOT,"reports","TGG_DURABLE_CHECKPOINT.json")
DURABLE_CHECKPOINT_STATE = os.path.join(ROOT,"reports","TGG_DURABLE_CHECKPOINT_SERVICE_STATE.json")
SELF_RESOLVE_STATE = os.path.join(ROOT,"reports","TGG_SELF_RESOLVER_STATE.json")
W08_GATE_STATE = os.path.join(ROOT,"reports","TGG_W08_ENV_GATE_STATE.json")

ACTIONS = {
    "status": "Read current TGG local service health.",
    "verify_core": "Run the allowlisted TGG core health check.",
    "launch_game": "Run the verified TGG master test-and-play launcher.",
    "open_video_studio": "Open the TGG Creator Studio workspace.",
    "verify_release": "Read the current verified release summary.",
    "master_checkpoint": "Read the latest master verified checkpoint.",
    "evidence_index": "Read the hash-indexed evidence receipt catalog.",
    "project_status": "Read unified project/control state.",
    "capacity": "Read current capacity gate.",
    "live_pulse": "Read latest live pulse.",
    "ue54_gate": "Read exact UE5.4/Fix16 gate state.",
    "r10_status": "Read current R10 multiclient launch/preflight state.",
    "health_history": "Read recent health history.",
    "pool_status": "Read physical 28-clip render state.",
    "pool_qc": "Read V20 identity and lip-sync gate.",
    "ltx_status": "Read current LTX model download progress.",
    "gates_status": "Read the physical G1-G4 and generation-lock state.",
    "open_live_viewer": "Open the TGG Live Viewer.",
    "open_ask_tgg": "Open the Ask TGG hands-on console.",
    "sync_control_room": "Return consolidated gate, Pool, LTX, and hub state.",
    "start_autopilot": "Start NEO local autonomous service supervisor.",
    "stop_autopilot": "Stop NEO local autonomous service supervisor.",
    "autopilot_status": "Read NEO autopilot state.",
    "repair_services": "Run the known TGG local start/repair bundle.",
    "recent_activity": "Read recent NEO workstation activity.",
    "auto_next": "Run the local NEO multi-check/autofix pass.",
    "open_device_intake": "Open TGG Device Intake.",
    "open_tgg_site": "Open the local TGG website preview.",
    "open_creator_dashboard": "Open TGG Creator Studio.",
    "open_pool": "Open The Pool in TGG Live Viewer.",
    "system_status": "Read consolidated workstation service status.",
    "start_auto_cycle": "Start NEO safe recurring AUTO NEXT cycle.",
    "stop_auto_cycle": "Stop NEO recurring AUTO NEXT cycle.",
    "auto_cycle_status": "Read NEO AUTO CYCLE state.",
    "start_ram": "Start the TGG RAM adaptive memory supervisor.",
    "ram_status": "Read TGG RAM live pressure and policy state.",
    "control_refresh": "Refresh scheduler, safety, project and unfinished-work state.",
    "unfinished_work": "Read the current unfinished-work scan.",
    "game_analysis": "Read the authoritative TGG Data Analysis game state and final certificate.",
    "game_status": "Read the live packaged TGG World process and save/log state.",
    "stop_game": "Stop the packaged TGG World process.",
    "restart_game": "Restart the packaged TGG World build.",
    "build_game_safe": "Run the RAM-gated single-thread Unreal build and refresh the packaged binary.",
    "build_game_status": "Read the current browser-triggered Unreal build state.",
    "game_log": "Read the latest packaged TGG World runtime log lines.",
    "open_game_folder": "Open the local TGG World playable folder.",
    "open_tgg_browser": "Launch or focus TGG Browser v4 Official.",
    "browser_three_pane": "Launch or focus the embedded TGG Data, Control, and web/media three-pane workspace.",
    "browser_status": "Read the authoritative TGG Browser v4 certificate and live process state."
    ,"resource_mode_status": "Read the active TGG resource/work mode."
    ,"free_ram_for_build": "Stop Video AI safely and wait for RAM headroom for Unreal builds."
    ,"prepare_video_mode": "Start Video AI when capacity allows without launching a render."
    ,"master_console_feed": "Read the embedded TGG OS master-console live feed."
    ,"reconnect_handshake": "Return the authoritative TGG local resume checkpoint and live engine state."
    ,"local_status": "Read TGG OS kernel, watchdog, checkpoint, RAM, and current job status."
    ,"self_resolve": "Search local TGG evidence and classify blocked/waiting work before asking the user."
    ,"w08_gate_status": "Read the strict W08 CUDA/MMLab five-gate state."
}

def probe(url):
    try:
        with urlopen(url, timeout=1.5) as r: return {"online": True, "status": r.status}
    except Exception as e: return {"online": False, "error": str(e)}

def status():
    comfy=probe(VIDEO+"/system_stats"); beta=probe("http://127.0.0.1:8791/health"); llm=probe(LLM+"/health")
    ram={}
    try:
        if os.path.exists(RAM_STATE): ram=json.load(open(RAM_STATE,encoding="utf-8-sig"))
    except: ram={}
    b=browser_status()
    return {"service":"TGG Workstation","status":"READY" if comfy.get("online") and beta.get("online") and llm.get("online") else "DEGRADED","comfyui":comfy,"betalab":beta,"local_llm":llm,"tgg_browser":{"version":b.get("version"),"engine":b.get("engine"),"running":b.get("running"),"single_window":b.get("single_window"),"internal_panes":b.get("internal_panes")},"tgg_ram":{"active":bool(ram.get("active")),"mode":ram.get("mode","UNKNOWN"),"free_gb":ram.get("physical_free_gb"),"used_percent":ram.get("physical_used_percent"),"heavy_job_policy":ram.get("heavy_job_policy")},"game_launcher_exists":os.path.exists(GAME),"gpu_runtime_exists":os.path.exists(os.path.join(ROOT,"ai_runtime","TGG_GPU_RUNTIME.json")),"timestamp":time.strftime("%Y-%m-%dT%H:%M:%S")}

def browser_status():
    cert={}
    try:
        if os.path.exists(TGG_BROWSER_CERT): cert=json.load(open(TGG_BROWSER_CERT,encoding="utf-8-sig"))
    except: cert={}
    count=0
    title=""
    try:
        ps=("$r='"+TGG_BROWSER_APP.replace("'","''")+"'; "
            "$p=@(Get-CimInstance Win32_Process -Filter \"Name='electron.exe'\" | Where-Object { $_.CommandLine -like ('*'+$r+'*') -and $_.CommandLine -notmatch '--type=' }); "
            "$v=@($p | ForEach-Object { Get-Process -Id $_.ProcessId -ErrorAction SilentlyContinue } | Where-Object { $_.MainWindowHandle -ne 0 }); "
            "[pscustomobject]@{count=$v.Count;title=($v|Select-Object -First 1 -ExpandProperty MainWindowTitle)}|ConvertTo-Json -Compress")
        r=_run_hidden(["powershell.exe","-NoProfile","-Command",ps],capture_output=True,text=True,timeout=6)
        row=json.loads((r.stdout or '{}').strip().splitlines()[-1] or '{}')
        count=int(row.get('count',0) or 0); title=str(row.get('title','') or '')
    except: pass
    return {
        "product":"TGG Browser",
        "version":"4.0 OFFICIAL",
        "engine":"Chromium / Electron",
        "running":count>0,
        "visible_windows":count,
        "single_window":count==1,
        "internal_panes":3,
        "microsoft_edge_browser_chrome_visible":False,
        "title":title,
        "certificate":cert
    }

def _tggworld_process_count():
    try:
        p=_run_hidden(["powershell.exe","-NoProfile","-Command","@(Get-Process TGGWorld -ErrorAction SilentlyContinue).Count"],capture_output=True,text=True,timeout=5)
        return int((p.stdout or "0").strip().splitlines()[-1] or 0)
    except: return 0

def game_status():
    running=_tggworld_process_count()>0
    last=[]
    all_lines=[]
    try:
        if os.path.exists(GAME_LOG):
            all_lines=open(GAME_LOG,encoding="utf-8",errors="replace").read().splitlines()
            last=all_lines[-18:]
    except: pass
    save_line=next((x for x in reversed(all_lines) if "TGG_LOAD: PASS" in x or "TGG_SAVE: result=PASS" in x),"")
    fatal=0
    try:
        if os.path.exists(GAME_LOG):
            text=open(GAME_LOG,encoding="utf-8",errors="replace").read()
            fatal=text.count("Fatal error")+text.count("Critical error")
    except: pass
    build_receipt={}
    try:
        if os.path.exists(GAME_BUILD_STATE): build_receipt=json.load(open(GAME_BUILD_STATE,encoding="utf-8-sig"))
    except: build_receipt={}
    receipt_exe=str(build_receipt.get("exe_path") or "")
    physical_exe=receipt_exe if receipt_exe and os.path.exists(receipt_exe) else GAME_EXE
    return {"running":running,"process_count":_tggworld_process_count(),"launcher_exists":os.path.exists(GAME),"binary_exists":os.path.exists(physical_exe),"binary_path":physical_exe,"log_exists":os.path.exists(GAME_LOG),"latest_save":save_line,"fatal_or_critical":fatal}

def build_game_status():
    st={"status":"NOT_STARTED"}
    try:
        if os.path.exists(GAME_BUILD_STATE): st=json.load(open(GAME_BUILD_STATE,encoding="utf-8-sig"))
    except Exception as e: st={"status":"UNKNOWN","error":str(e)}
    try:
        tail=open(GAME_BUILD_LOG,encoding="utf-8",errors="replace").read().splitlines()[-18:] if os.path.exists(GAME_BUILD_LOG) else []
    except: tail=[]
    st["tail"]=tail
    return st

def log_activity(action):
    if action in {"recent_activity","status","system_status","local_status","reconnect_handshake","pool_status","ltx_status","gates_status","autopilot_status","ram_status","browser_status","master_console_feed","game_status","build_game_status"}: return
    try:
        os.makedirs(os.path.dirname(ACTIVITY_LOG),exist_ok=True)
        row={"time":time.strftime("%Y-%m-%dT%H:%M:%S"),"action":action}
        with open(ACTIVITY_LOG,"a",encoding="utf-8") as f: f.write(json.dumps(row)+"\n")
    except: pass

def _read_json(path):
    try:
        if os.path.exists(path): return json.load(open(path,encoding="utf-8-sig"))
    except: pass
    return {}

def reconnect_handshake():
    kernel=_read_json(KERNEL_STATE); engine=_read_json(CONTINUOUS_STATE); queue=_read_json(CONTINUOUS_QUEUE); watch=_read_json(CONTINUOUS_WATCHDOG); checkpoint=_read_json(DURABLE_CHECKPOINT); cpstate=_read_json(DURABLE_CHECKPOINT_STATE); ram=_read_json(RAM_STATE); unfinished=_read_json(UNFINISHED_STATE)
    age=None
    try:
        import datetime as _dt
        hb=str(engine.get("heartbeat","")).replace("Z","+00:00")
        if hb:
            d=_dt.datetime.fromisoformat(hb); now=_dt.datetime.now(d.tzinfo) if d.tzinfo else _dt.datetime.now(); age=round((now-d).total_seconds(),1)
    except: age=None
    return {
        "authority":"TGG OS LOCAL STATE",
        "resume":"FROM_LOCAL_CHECKPOINT",
        "checkpoint_id":checkpoint.get("checkpoint_id"),
        "checkpoint_saved_at":checkpoint.get("saved_at"),
        "checkpoint_reason":checkpoint.get("reason"),
        "checkpoint_signature":checkpoint.get("signature"),
        "kernel":{"running":kernel.get("running"),"auto_next":kernel.get("auto_next"),"chat_dependency":kernel.get("chat_dependency"),"stream_cache_dependency":kernel.get("stream_cache_dependency"),"continuous_engine_online":kernel.get("continuous_engine_online"),"checkpoint_service_online":kernel.get("checkpoint_service_online")},
        "engine":{"active":engine.get("active"),"current_job":engine.get("current_job"),"detail":engine.get("detail"),"heartbeat":engine.get("heartbeat"),"heartbeat_age_seconds":age,"cycle":engine.get("cycle"),"completed_jobs":engine.get("completed_jobs"),"independent_of_chatgpt":engine.get("independent_of_chatgpt"),"chat_connection_required":engine.get("chat_connection_required")},
        "watchdog":watch,
        "checkpoint_service":cpstate,
        "ram":{"mode":ram.get("mode"),"free_gb":ram.get("physical_free_gb"),"heavy_job_policy":ram.get("heavy_job_policy")},
        "queue":queue,
        "unfinished_count":unfinished.get("unfinished_count"),
        "instruction":"Resume from this local state; do not reconstruct work from chat history."
    }

def local_status():
    h=reconnect_handshake()
    return {"tgg_os":"ONLINE" if h["kernel"].get("running") else "OFFLINE","job_engine":"ONLINE" if h["engine"].get("active") else "OFFLINE","current_job":h["engine"].get("current_job"),"engine_heartbeat":h["engine"].get("heartbeat"),"heartbeat_age_seconds":h["engine"].get("heartbeat_age_seconds"),"watchdog_action":h["watchdog"].get("action"),"checkpoint_service":"ONLINE" if h["checkpoint_service"].get("active") else "OFFLINE","checkpoint_id":h.get("checkpoint_id"),"checkpoint_saved_at":h.get("checkpoint_saved_at"),"ram":h.get("ram"),"auto_next":h["kernel"].get("auto_next"),"chat_dependency":h["kernel"].get("chat_dependency"),"stream_cache_dependency":h["kernel"].get("stream_cache_dependency")}


def live_jobs_state():
    engine=_read_json(CONTINUOUS_STATE); queue=_read_json(CONTINUOUS_QUEUE); ram=_read_json(RAM_STATE)
    w08={}
    for name in ("TGG_W08_POSTINSTALL_EVIDENCE_STATE.json","TGG_POOL_W08_RETRACK_WATCH_STATE.json","TGG_W08_ENV_GATE_STATE.json","TGG_W08_ENV_RECOVERY.json"):
        p=os.path.join(ROOT,"reports",name)
        d=_read_json(p)
        if d:
            w08=d; w08.setdefault("source",name); break
    age=None
    try:
        import datetime as _dt
        hb=str(engine.get("heartbeat","")).replace("Z","+00:00")
        if hb:
            d=_dt.datetime.fromisoformat(hb); now=_dt.datetime.now(d.tzinfo) if d.tzinfo else _dt.datetime.now(); age=round((now-d).total_seconds(),1)
    except: age=None
    log_path=os.path.join(ROOT,"reports","TGG_CONTINUOUS_JOB_ENGINE.log")
    tail=[]
    try:
        if os.path.exists(log_path): tail=open(log_path,encoding="utf-8",errors="replace").read().splitlines()[-24:]
    except: tail=[]
    return {"engine":engine,"queue":queue,"ram":ram,"w08":w08,"unreal_gates":_read_json(os.path.join(ROOT,"reports","TGG_UNREAL_7_GATE_STATE.json")),"heartbeat_age_seconds":age,"log_tail":tail,"updated":time.strftime("%Y-%m-%dT%H:%M:%S")}

def master_console_feed():
    ram={}
    try:
        if os.path.exists(RAM_STATE): ram=json.load(open(RAM_STATE,encoding="utf-8-sig"))
    except: ram={}
    guard={}
    guard_state=os.path.join(ROOT,"reports","TGG_CONSOLE_GUARD_STATE.json")
    try:
        if os.path.exists(guard_state): guard=json.load(open(guard_state,encoding="utf-8-sig"))
    except: guard={}
    job_engine={}
    job_state=os.path.join(ROOT,"reports","TGG_CONTINUOUS_JOB_ENGINE_STATE.json")
    try:
        if os.path.exists(job_state): job_engine=json.load(open(job_state,encoding="utf-8-sig"))
    except: job_engine={}
    rows=[]
    try:
        if os.path.exists(ACTIVITY_LOG):
            for line in open(ACTIVITY_LOG,encoding="utf-8",errors="replace").read().splitlines()[-24:]:
                try: rows.append(json.loads(line))
                except: pass
    except: pass
    g=game_status(); b=browser_status(); st=status(); build=build_game_status(); w08=_read_json(W08_GATE_STATE)
    return {
        "surface":"TGG OS MASTER CONSOLE",
        "system":st.get("status","UNKNOWN"),
        "browser":"ONLINE" if b.get("running") else "OFFLINE",
        "game":"RUNNING" if g.get("running") else "STOPPED",
        "save":g.get("latest_save",""),
        "fatal_or_critical":g.get("fatal_or_critical",0),
        "build":str(build.get("status","NOT_STARTED")).upper(),
        "video_ai":"ONLINE" if st.get("comfyui",{}).get("online") else "OFFLINE",
        "ram_mode":ram.get("mode","UNKNOWN"),
        "ram_free_gb":ram.get("physical_free_gb"),
        "heavy_job_policy":ram.get("heavy_job_policy"),
        "console_guard":guard,
        "job_engine":{
            "active":bool(job_engine.get("active")),
            "independent_of_chatgpt":bool(job_engine.get("independent_of_chatgpt")),
            "current_job":job_engine.get("current_job","NOT_STARTED"),
            "detail":job_engine.get("detail",""),
            "cycle":job_engine.get("cycle",0),
            "completed_jobs":job_engine.get("completed_jobs",0),
            "heartbeat":job_engine.get("heartbeat",""),
            "chat_connection_required":bool(job_engine.get("chat_connection_required",False))
        },
        "w08_gate":w08,
        "activity":rows,
        "updated":time.strftime("%Y-%m-%dT%H:%M:%S")
    }

def run_action(action):
    log_activity(action)
    if action=="reconnect_handshake": return {"ok":True,"action":action,"result":reconnect_handshake()}
    if action=="local_status": return {"ok":True,"action":action,"result":local_status()}
    if action=="w08_gate_status": return {"ok":True,"action":action,"result":_read_json(W08_GATE_STATE)}
    if action=="open_tgg_browser":
        if not os.path.exists(TGG_BROWSER_LAUNCHER): return {"ok":False,"action":action,"error":"TGG Browser launcher absent"}
        subprocess.Popen(["cmd.exe","/c",TGG_BROWSER_LAUNCHER],creationflags=subprocess.CREATE_NO_WINDOW)
        time.sleep(.25)
        return {"ok":True,"action":action,"result":browser_status()}
    if action=="browser_three_pane":
        if not os.path.exists(TGG_BROWSER_LAUNCHER): return {"ok":False,"action":action,"error":"TGG Browser launcher absent"}
        subprocess.Popen(["cmd.exe","/c",TGG_BROWSER_LAUNCHER],creationflags=subprocess.CREATE_NO_WINDOW)
        time.sleep(.25)
        st=browser_status(); st.update({"layout":"TGG_SINGLE_WINDOW_THREE_PANE","embedded":True})
        return {"ok":True,"action":action,"result":st}
    if action=="browser_status":
        return {"ok":True,"action":action,"result":browser_status()}
    if action=="master_console_feed":
        return {"ok":True,"action":action,"result":master_console_feed()}
    if action=="resource_mode_status":
        gs=game_status(); comfy=probe(VIDEO+"/system_stats").get("online")
        ram={}
        try:
            if os.path.exists(RAM_STATE): ram=json.load(open(RAM_STATE,encoding="utf-8-sig"))
        except: ram={}
        if comfy and gs.get("running"): mode="HYBRID_PROTECT" if str(ram.get("heavy_job_policy","")).upper() in ("HOLD","BLOCK") else "HYBRID"
        elif comfy: mode="VIDEO_AI"
        elif gs.get("running"): mode="GAME"
        else: mode="LIGHT"
        return {"ok":True,"action":action,"result":{"mode":mode,"game_running":bool(gs.get("running")),"video_ai_online":bool(comfy),"ram_mode":ram.get("mode","UNKNOWN"),"free_gb":ram.get("physical_free_gb"),"heavy_job_policy":ram.get("heavy_job_policy")}}
    if action=="free_ram_for_build":
        if probe(VIDEO+"/system_stats").get("online"):
            run_action("stop_video_ai")
        time.sleep(.5)
        ram={}
        try:
            if os.path.exists(RAM_STATE): ram=json.load(open(RAM_STATE,encoding="utf-8-sig"))
        except: ram={}
        safe=str(ram.get("heavy_job_policy","")).upper() not in ("HOLD","BLOCK")
        return {"ok":True,"action":action,"result":{"message":"Video AI stopped and RAM headroom rechecked","ram":ram,"safe_to_build":safe}}
    if action=="prepare_video_mode":
        b=build_game_status()
        if str(b.get("status","")).upper()=="RUNNING": return {"ok":False,"action":action,"error":"Unreal build is running; Video AI start deferred"}
        return run_action("start_video_ai")
    if action=="game_analysis":
        analysis={}; cert={}
        try:
            if os.path.exists(GAME_ANALYSIS): analysis=json.load(open(GAME_ANALYSIS,encoding="utf-8-sig"))
        except: analysis={}
        try:
            if os.path.exists(GAME_CERTIFICATE): cert=json.load(open(GAME_CERTIFICATE,encoding="utf-8-sig"))
        except: cert={}
        return {"ok":bool(analysis or cert),"action":action,"result":{"authority":"TGG DATA ANALYSIS","analysis":analysis,"certificate":cert}}
    if action=="start_video_ai":
        if probe(VIDEO+"/system_stats").get("online"): return {"ok":True,"action":action,"result":"TGG Video AI already online"}
        ram={}
        try:
            if os.path.exists(RAM_STATE): ram=json.load(open(RAM_STATE,encoding="utf-8-sig"))
        except: ram={}
        if str(ram.get("heavy_job_policy","")).upper() in ("HOLD","BLOCK"):
            return {"ok":False,"action":action,"error":"TGG RAM safety is holding heavy services"}
        if not (os.path.exists(COMFY_PY) and os.path.exists(COMFY_MAIN)):
            return {"ok":False,"action":action,"error":"existing low-VRAM Comfy runtime is incomplete"}
        out=open(COMFY_LOG,"a",encoding="utf-8")
        subprocess.Popen([COMFY_PY,COMFY_MAIN,"--listen","127.0.0.1","--port","8188","--lowvram","--preview-method","none","--disable-auto-launch"],cwd=COMFY_ROOT,stdout=out,stderr=subprocess.STDOUT,creationflags=subprocess.CREATE_NO_WINDOW)
        for _ in range(12):
            time.sleep(.5)
            if probe(VIDEO+"/system_stats").get("online"):
                return {"ok":True,"action":action,"result":"TGG Video AI / ComfyUI online"}
        return {"ok":True,"action":action,"result":"TGG Video AI startup launched; still warming up"}
    if action=="stop_video_ai":
        ps="$p=Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -like '*ComfyUI*main.py*' -and $_.Name -like 'python*' }; $p | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }"
        _run_hidden(["powershell.exe","-NoProfile","-Command",ps],capture_output=True,text=True,timeout=10)
        time.sleep(.5)
        return {"ok":True,"action":action,"result":"TGG Video AI / ComfyUI stopped","online":probe(VIDEO+"/system_stats").get("online")}
    if action=="game_status": return {"ok":True,"action":action,"result":game_status()}
    if action=="build_game_status": return {"ok":True,"action":action,"result":build_game_status()}
    if action=="game_log":
        if not os.path.exists(GAME_LOG): return {"ok":False,"action":action,"error":"TGG World runtime log absent"}
        return {"ok":True,"action":action,"result":open(GAME_LOG,encoding="utf-8",errors="replace").read().splitlines()[-80:]}
    if action=="open_game_folder":
        if not os.path.isdir(GAME_ROOT): return {"ok":False,"action":action,"error":"TGG World playable folder absent"}
        os.startfile(GAME_ROOT); return {"ok":True,"action":action,"result":"TGG World playable folder opened"}
    if action=="stop_game":
        _run_hidden(["powershell.exe","-NoProfile","-Command","Get-Process TGGWorld -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue"],capture_output=True,text=True,timeout=8)
        time.sleep(.4); return {"ok":True,"action":action,"result":"TGG World stopped","status":game_status()}
    if action=="restart_game":
        run_action("stop_game")
        if not os.path.exists(GAME): return {"ok":False,"action":action,"error":"current TGG World launcher absent"}
        subprocess.Popen(["cmd.exe","/c",GAME],creationflags=subprocess.CREATE_NO_WINDOW)
        time.sleep(1.2); return {"ok":True,"action":action,"result":"TGG World restarted","status":game_status()}
    if action=="build_game_safe":
        current=build_game_status()
        if str(current.get("status","")).upper()=="RUNNING": return {"ok":True,"action":action,"result":"Build already running","build":current}
        ram={}
        try:
            if os.path.exists(RAM_STATE): ram=json.load(open(RAM_STATE,encoding="utf-8-sig"))
        except: ram={}
        policy=str(ram.get("heavy_job_policy","")).upper()
        free=float(ram.get("physical_free_gb") or 0)
        if policy in ("HOLD","BLOCK") or (free and free < 6.0):
            return {"ok":False,"action":action,"error":f"SAFE BUILD held by TGG RAM ({ram.get('mode','UNKNOWN')} / {free:.1f} GB free). Stop Video AI or free memory, then retry.","ram":ram}
        if not os.path.exists(GAME_BUILD_PS): return {"ok":False,"action":action,"error":"safe build script absent"}
        subprocess.Popen(["powershell.exe","-NoProfile","-ExecutionPolicy","Bypass","-File",GAME_BUILD_PS],creationflags=subprocess.CREATE_NO_WINDOW)
        time.sleep(.7); return {"ok":True,"action":action,"result":"Safe Unreal build started","build":build_game_status()}
    if action=="start_ram":
        running=False
        if os.path.exists(RAM_PID):
            try:
                pid=int(open(RAM_PID).read().strip()); running=_run_hidden(["powershell.exe","-NoProfile","-Command",f"if(Get-Process -Id {pid} -ErrorAction SilentlyContinue){{exit 0}}else{{exit 1}}"],timeout=5).returncode==0
            except: running=False
        if not running and os.path.exists(RAM_PS):
            subprocess.Popen(["powershell.exe","-NoProfile","-ExecutionPolicy","Bypass","-File",RAM_PS],creationflags=subprocess.CREATE_NO_WINDOW)
            time.sleep(.7)
        return {"ok":True,"action":action,"result":"TGG RAM supervisor active"}
    if action=="ram_status":
        if not os.path.exists(RAM_STATE):
            try: run_action("start_ram"); time.sleep(.4)
            except: pass
        if not os.path.exists(RAM_STATE): return {"ok":False,"action":action,"error":"TGG RAM state absent"}
        try: return {"ok":True,"action":action,"result":json.load(open(RAM_STATE,encoding="utf-8-sig"))}
        except Exception as e: return {"ok":False,"action":action,"error":str(e)}
    if action=="control_refresh":
        if not os.path.exists(CONTROL_REFRESH_PS): return {"ok":False,"action":action,"error":"control refresh script absent"}
        try:
            p=_run_hidden(["powershell.exe","-NoProfile","-ExecutionPolicy","Bypass","-File",CONTROL_REFRESH_PS],capture_output=True,text=True,timeout=45)
            result={}
            if os.path.exists(CONTROL_REFRESH_STATE): result=json.load(open(CONTROL_REFRESH_STATE,encoding="utf-8-sig"))
            return {"ok":p.returncode==0 and bool(result.get("ok",True)),"action":action,"result":result,"exit_code":p.returncode}
        except Exception as e: return {"ok":False,"action":action,"error":str(e)}
    if action=="unfinished_work":
        if not os.path.exists(UNFINISHED_STATE):
            try: run_action("control_refresh")
            except: pass
        if not os.path.exists(UNFINISHED_STATE): return {"ok":False,"action":action,"error":"unfinished-work state absent"}
        try: return {"ok":True,"action":action,"result":json.load(open(UNFINISHED_STATE,encoding="utf-8-sig"))}
        except Exception as e: return {"ok":False,"action":action,"error":str(e)}
    if action=="start_auto_cycle":
        running=False
        if os.path.exists(AUTO_CYCLE_PID):
            try:
                pid=int(open(AUTO_CYCLE_PID).read().strip()); running=_run_hidden(["powershell.exe","-NoProfile","-Command",f"if(Get-Process -Id {pid} -ErrorAction SilentlyContinue){{exit 0}}else{{exit 1}}"],timeout=5).returncode==0
            except: running=False
        if not running and os.path.exists(AUTO_CYCLE_PS):
            subprocess.Popen(["powershell.exe","-NoProfile","-ExecutionPolicy","Bypass","-File",AUTO_CYCLE_PS],creationflags=subprocess.CREATE_NO_WINDOW)
            time.sleep(.7)
        return {"ok":True,"action":action,"result":"NEO AUTO CYCLE active (5 minute safe AUTO NEXT loop)"}
    if action=="stop_auto_cycle":
        if os.path.exists(AUTO_CYCLE_PID):
            try:
                pid=int(open(AUTO_CYCLE_PID).read().strip()); _run_hidden(["powershell.exe","-NoProfile","-Command",f"Stop-Process -Id {pid} -Force -ErrorAction SilentlyContinue"],capture_output=True,text=True,timeout=6)
            except: pass
            try: os.remove(AUTO_CYCLE_PID)
            except: pass
        try:
            st={"active":False,"healthy":True,"summary":"AUTO CYCLE stopped","last_run":time.strftime("%Y-%m-%dT%H:%M:%S")}
            open(AUTO_CYCLE_STATE,"w",encoding="utf-8").write(json.dumps(st,indent=2))
        except: pass
        return {"ok":True,"action":action,"result":"NEO AUTO CYCLE stopped"}
    if action=="auto_cycle_status":
        if not os.path.exists(AUTO_CYCLE_STATE): return {"ok":True,"action":action,"result":{"active":False,"state":"NOT_STARTED"}}
        try: return {"ok":True,"action":action,"result":json.load(open(AUTO_CYCLE_STATE,encoding="utf-8-sig"))}
        except Exception as e: return {"ok":False,"action":action,"error":str(e)}
    if action=="self_resolve":
        return {"ok":True,"action":action,"result":sweep_queue()}
    if action=="auto_next":
        snap={"status":status()}
        try: snap["self_resolution"]=sweep_queue()
        except Exception as e: snap["self_resolution"]={"status":"ERROR","error":str(e)}
        try: run_action("start_ram")
        except: pass
        try: snap["control_refresh"]=run_action("control_refresh")
        except Exception as e: snap["control_refresh"]={"ok":False,"error":str(e)}
        for name in ("sync_control_room","autopilot_status","pool_status","gates_status","ltx_status","ram_status","unfinished_work"):
            try: snap[name]=run_action(name)
            except Exception as e: snap[name]={"ok":False,"error":str(e)}
        repair_needed = snap["status"].get("status") != "READY"
        snap["repair_policy"] = {
            "automatic_full_bundle_repair": False,
            "repair_needed": repair_needed,
            "reason": "Console Storm Guard V2 suppresses RUN_TGG_AUTOPILOT.cmd from AUTO NEXT."
        }
        return {"ok":True,"action":action,"result":{"mode":"NEO_AUTO_NEXT","repaired":False,"repair_needed":repair_needed,"snapshot":snap}}
    if action=="status": return {"ok":True,"action":action,"result":status()}
    if action=="recent_activity":
        if not os.path.exists(ACTIVITY_LOG): return {"ok":True,"action":action,"result":[]}
        rows=[]
        for line in open(ACTIVITY_LOG,encoding="utf-8",errors="replace").read().splitlines()[-20:]:
            try: rows.append(json.loads(line))
            except: pass
        return {"ok":True,"action":action,"result":rows[::-1]}
    if action=="start_autopilot":
        running=False
        if os.path.exists(AUTOPILOT_PID):
            try:
                pid=int(open(AUTOPILOT_PID).read().strip()); running=_run_hidden(["powershell.exe","-NoProfile","-Command",f"if(Get-Process -Id {pid} -ErrorAction SilentlyContinue){{exit 0}}else{{exit 1}}"],timeout=5).returncode==0
            except: running=False
        if not running and os.path.exists(AUTOPILOT_PS):
            subprocess.Popen(["powershell.exe","-NoProfile","-ExecutionPolicy","Bypass","-File",AUTOPILOT_PS],creationflags=subprocess.CREATE_NO_WINDOW)
            time.sleep(.6)
        return {"ok":True,"action":action,"result":"NEO Autopilot active"}
    if action=="stop_autopilot":
        if os.path.exists(AUTOPILOT_PID):
            try:
                pid=int(open(AUTOPILOT_PID).read().strip()); _run_hidden(["powershell.exe","-NoProfile","-Command",f"Stop-Process -Id {pid} -Force -ErrorAction SilentlyContinue"],capture_output=True,text=True,timeout=6)
            except: pass
            try: os.remove(AUTOPILOT_PID)
            except: pass
        return {"ok":True,"action":action,"result":"NEO Autopilot stopped"}
    if action=="autopilot_status":
        if not os.path.exists(AUTOPILOT_STATE): return {"ok":True,"action":action,"result":{"active":False,"state":"NOT_STARTED"}}
        try: return {"ok":True,"action":action,"result":json.load(open(AUTOPILOT_STATE,encoding="utf-8-sig"))}
        except Exception as e: return {"ok":False,"action":action,"error":str(e)}
    if action=="repair_services":
        return {"ok":False,"action":action,"suppressed":True,"error":"TGG Console Storm Guard V2: full RUN_TGG_AUTOPILOT.cmd repair bundle is disabled. Use targeted service repair only."}
    if action=="open_device_intake":
        if not probe(DEVICE_INTAKE).get("online"): return {"ok":False,"action":action,"error":"TGG Device Intake offline"}
        os.startfile(DEVICE_INTAKE); return {"ok":True,"action":action,"result":"TGG Device Intake opened"}
    if action=="open_tgg_site":
        if not probe(TGG_SITE).get("online"): return {"ok":False,"action":action,"error":"TGG website preview offline"}
        os.startfile(TGG_SITE); return {"ok":True,"action":action,"result":"TGG website opened"}
    if action=="open_creator_dashboard":
        if not probe(CREATOR_STUDIO).get("online"): return {"ok":False,"action":action,"error":"TGG Creator Studio offline"}
        os.startfile(CREATOR_STUDIO); return {"ok":True,"action":action,"result":"TGG Creator Dashboard opened"}
    if action=="open_pool":
        if not probe(LIVE_VIEWER).get("online"): return {"ok":False,"action":action,"error":"TGG Live Viewer offline"}
        os.startfile(LIVE_VIEWER); return {"ok":True,"action":action,"result":"The Pool opened in TGG Live Viewer"}
    if action=="system_status":
        return {"ok":True,"action":action,"result":status()}
    if action=="verify_core":
        if not os.path.exists(CORE): return {"ok":False,"action":action,"error":"core verifier absent"}
        p=_run_hidden(["cmd.exe","/c",CORE],capture_output=True,text=True,timeout=60)
        return {"ok":p.returncode==0,"action":action,"exit_code":p.returncode,"output":(p.stdout+p.stderr)[-5000:]}
    if action=="launch_game":
        if _tggworld_process_count()>0: return {"ok":True,"action":action,"result":"TGG World already running","status":game_status()}
        if not os.path.exists(GAME): return {"ok":False,"action":action,"error":"current TGG World launcher absent"}
        subprocess.Popen(["cmd.exe","/c",GAME],creationflags=subprocess.CREATE_NO_WINDOW)
        time.sleep(.8)
        return {"ok":True,"action":action,"result":"current certified TGG World launcher started","status":game_status()}
    if action=="open_video_studio":
        if not probe(CREATOR_STUDIO).get("online"): return {"ok":False,"action":action,"error":"TGG Creator Studio offline"}
        os.startfile(CREATOR_STUDIO); return {"ok":True,"action":action,"result":"TGG Creator Studio opened"}
    if action=="verify_release":
        if not os.path.exists(SUMMARY): return {"ok":False,"action":action,"error":"release summary absent"}
        return {"ok":True,"action":action,"result":open(SUMMARY,encoding="utf-8",errors="replace").read()}
    if action=="master_checkpoint":
        if not os.path.exists(CHECKPOINT): return {"ok":False,"action":action,"error":"master checkpoint absent"}
        return {"ok":True,"action":action,"result":json.load(open(CHECKPOINT,encoding="utf-8-sig"))}
    if action=="evidence_index":
        if not os.path.exists(RECEIPT_INDEX): return {"ok":False,"action":action,"error":"receipt index absent"}
        idx=json.load(open(RECEIPT_INDEX,encoding="utf-8-sig"))
        return {"ok":True,"action":action,"result":{"receipt_count":idx.get("receipt_count"),"index_sha256":__import__("hashlib").sha256(open(RECEIPT_INDEX,"rb").read()).hexdigest().upper(),"evidence_pack_exists":os.path.exists(EVIDENCE_PACK),"evidence_pack_size":os.path.getsize(EVIDENCE_PACK) if os.path.exists(EVIDENCE_PACK) else 0}}
    if action=="open_live_viewer":
        url="http://127.0.0.1:8766/live.html"
        if os.path.exists(TGG_BROWSER_ELECTRON) and os.path.isdir(TGG_BROWSER_APP):
            subprocess.Popen([TGG_BROWSER_ELECTRON,TGG_BROWSER_APP,url],creationflags=subprocess.CREATE_NO_WINDOW)
            return {"ok":True,"action":action,"result":"TGG Live Viewer opened inside TGG Browser"}
        os.startfile(url); return {"ok":True,"action":action,"result":"TGG Live Viewer opened"}
    if action=="open_ask_tgg":
        url="http://127.0.0.1:8766/ask.html"
        if os.path.exists(TGG_BROWSER_ELECTRON) and os.path.isdir(TGG_BROWSER_APP):
            subprocess.Popen([TGG_BROWSER_ELECTRON,TGG_BROWSER_APP,url],creationflags=subprocess.CREATE_NO_WINDOW)
            return {"ok":True,"action":action,"result":"Ask TGG opened inside TGG Browser"}
        os.startfile(url); return {"ok":True,"action":action,"result":"Ask TGG opened"}
    if action=="sync_control_room":
        pool={"completed_count":0,"failed_count":0,"total":28}
        if os.path.exists(POOL_STATE):
            ps=json.load(open(POOL_STATE,encoding="utf-8-sig")); pool={"completed_count":len(ps.get("completed",{})),"failed_count":len(ps.get("failed",{})),"total":28}
        qc=open(POOL_QC,encoding="utf-8",errors="replace").read() if os.path.exists(POOL_QC) else "QC source absent"
        return {"ok":True,"action":action,"result":{"hub":status(),"pool":pool,"qc":qc,"generation_lock":"LOCKED" if "NOT_YET_VERIFIED" in qc else "REVIEW","final":"NOT_COMPLETE"}}
    if action=="pool_status":
        if not os.path.exists(POOL_STATE): return {"ok":False,"action":action,"error":"pool state absent"}
        state=json.load(open(POOL_STATE,encoding="utf-8-sig")); completed=list(state.get("completed",{}).keys()); failed=list(state.get("failed",{}).keys())
        return {"ok":True,"action":action,"result":{"completed":completed,"completed_count":len(completed),"failed":failed,"failed_count":len(failed),"total":28}}
    if action=="pool_qc":
        if not os.path.exists(POOL_QC): return {"ok":False,"action":action,"error":"pool QC absent"}
        return {"ok":True,"action":action,"result":open(POOL_QC,encoding="utf-8",errors="replace").read()}
    if action=="gates_status":
        if not os.path.exists(FALLBACK_CERT): return {"ok":False,"action":action,"error":"fallback certificate absent"}
        cert=json.load(open(FALLBACK_CERT,encoding="utf-8-sig"))
        up=json.load(open(LTXV2B_STATE,encoding="utf-8-sig")) if os.path.exists(LTXV2B_STATE) else {}
        return {"ok":True,"action":action,"result":{"certification_scope":"WAN22_FALLBACK_ONLY","fallback_certified":cert.get("status")=="TGG_COMPLETE_100_PERCENT_FALLBACK_CERTIFIED","certificate":cert,"ltxv2b_upgrade":up,"generation_lock":"WAN22_CERTIFIED_LTXV2B_NOT_PROMOTED" if not up.get("complete") else "LTXV2B_READY_FOR_VALIDATION"}}
    if action=="ltx_status":
        if not os.path.exists(LTXV2B_STATE): return {"ok":False,"action":action,"error":"LTXV2B state absent"}
        st=json.load(open(LTXV2B_STATE,encoding="utf-8-sig"))
        target=4461695684
        size_bytes=0
        try: size_bytes=os.path.getsize(st.get("model", ""))
        except: pass
        pct=round((size_bytes/target)*100,1) if target else None
        return {"ok":True,"action":action,"result":{"percent":pct,"size_bytes":size_bytes,"target_bytes":target,"complete":bool(st.get("complete")),"comfy_online":st.get("comfy_online"),"fallback":st.get("fallback","WAN22"),"updated":st.get("updated")}}
    if action in ("project_status","capacity","live_pulse","ue54_gate","r10_status","health_history"):
        files={"project_status":os.path.join(ROOT,"reports","TGG_UNIFIED_CONTROL_MANIFEST.json"),"capacity":os.path.join(ROOT,"reports","TGG_CAPACITY_RECHECK.json"),"live_pulse":os.path.join(ROOT,"reports","TGG_LIVE_PULSE.json"),"ue54_gate":os.path.join(ROOT,"reports","TGG_UE_WATCH_STATUS.json"),"r10_status":os.path.join(ROOT,"reports","TGG_R10_IMMEDIATE_PREFLIGHT.json"),"health_history":os.path.join(ROOT,"reports","TGG_HEALTH_HISTORY.log")}
        path=files[action]
        if not os.path.exists(path): return {"ok":False,"action":action,"error":"state source absent"}
        if action=="health_history": return {"ok":True,"action":action,"result":open(path,encoding="utf-8",errors="replace").read().splitlines()[-20:]}
        return {"ok":True,"action":action,"result":json.load(open(path,encoding="utf-8-sig"))}
    return {"ok":False,"error":"action not allowlisted"}

AUTONOMOUS_SAFE_ACTIONS = {
    "status","system_status","local_status","reconnect_handshake","unfinished_work",
    "project_status","capacity","live_pulse","pool_status","pool_qc","ltx_status",
    "gates_status","browser_status","game_status","build_game_status","game_log",
    "ram_status","master_console_feed","recent_activity","control_refresh","verify_core",
    "start_ram","auto_next","repair_services"
}

def _compact(value, limit=9000):
    try: text=json.dumps(value,ensure_ascii=False,default=str)
    except: text=str(value)
    return text if len(text)<=limit else text[:limit]+"...[truncated]"

def _report_json(name):
    return _read_json(os.path.join(ROOT,"reports",name))

def _self_evidence(prompt):
    q=str(prompt or "").lower()
    ev={
        "local_status": local_status(),
        "system_status": status(),
        "unfinished_work": _read_json(UNFINISHED_STATE),
        "recent_activity": run_action("recent_activity").get("result",[])[:8]
    }
    if any(k in q for k in ("pool","lip","sync","identity","w01","w02","w03","w04","w05","w06","w07","w08","creative qc")):
        ev["pool_identity"]=_report_json("TGG_POOL_V21B_IDENTITY_SELECTION.json")
        ev["pool_visual_qc"]=_report_json("TGG_POOL_V21B_TEMPORAL_VISUAL_QC.json")
        ev["pool_audio_qc"]=_report_json("TGG_POOL_V21B_AUDIO_QC.json")
        ev["pool_av_correlation"]=_report_json("TGG_POOL_AV_MOUTH_CORRELATION.json")
        ev["pool_timing"]=_report_json("TGG_POOL_AV_TIMING_QA.json")
        ev["pool_creative_gate"]=_report_json("TGG_POOL_V20_CREATIVE_GATE_RECOVERED.json")
    if any(k in q for k in ("ltx","vae","comfy","video ai","download","safetensor","render")):
        ev["vae_repair"]=_report_json("TGG_LTXV2B_VAE_REPAIR.json")
        ev["ltx_state"]=_read_json(LTXV2B_STATE)
        ev["gates"]=_read_json(FALLBACK_CERT)
    if any(k in q for k in ("blogger","website","site","deploy","auth","oauth")):
        for n in ("TGG_SITE_FINISH_EDGE_RESULT.json","TGG_SITE_LOCAL_QA_VERIFIED.json","TGG_CREATOR_SURFACE_QA.json"):
            ev[n]=_report_json(n)
    if any(k in q for k in ("browser","extension","three pane","three-pane")):
        ev["browser_status"]=browser_status()
        ev["browser_certificate"]=_report_json("TGG_BROWSER_V4_OFFICIAL_CERTIFICATE.json")
    if any(k in q for k in ("game","unreal","ue5","build","pie","mission")):
        ev["game_status"]=game_status(); ev["build_status"]=build_game_status()
        ev["game_analysis"]=_report_json("TGG_DATA_ANALYSIS_GAME.json")
    return ev

def _call_local_llm(messages, max_tokens=420):
    payload=json.dumps({"model":"tgg-local","messages":messages,"temperature":0.25,"max_tokens":max_tokens}).encode()
    req=Request(LLM+"/v1/chat/completions",data=payload,headers={"Content-Type":"application/json"},method="POST")
    with urlopen(req,timeout=120) as r: out=json.loads(r.read())
    return str(out["choices"][0]["message"]["content"]).strip()

def autonomous_resolve(prompt):
    evidence=_self_evidence(prompt)
    actions=[]
    system=("You are TGG Autonomous Resolver running on The-Studio. Do the operator's lookup work yourself. "
            "Never ask the operator to inspect logs, find files, check status, or answer a question that local evidence can answer. "
            "Use the supplied LOCAL EVIDENCE first. If one SAFE ACTION is needed, reply only TGG_ACTION:<name> where name is from the provided safe list. "
            "Do not request destructive actions. Never fake PASS/100%. Ask the operator only for external consent/credentials or a truly subjective creative preference. "
            "Otherwise answer directly and decisively, including the evidence-based next step when useful.")
    for _ in range(3):
        messages=[{"role":"system","content":system+"\nSAFE ACTIONS: "+", ".join(sorted(AUTONOMOUS_SAFE_ACTIONS))},
                  {"role":"user","content":"REQUEST:\n"+str(prompt)+"\n\nLOCAL EVIDENCE:\n"+_compact(evidence,12000)}]
        answer=_call_local_llm(messages)
        first=(answer.splitlines()[0].strip() if answer else "")
        if first.upper().startswith("TGG_ACTION:"):
            act=first.split(":",1)[1].strip().lower()
            if act in AUTONOMOUS_SAFE_ACTIONS and act not in actions:
                result=run_action(act); actions.append(act); evidence["action_"+act]=result
                continue
        state={"mode":"TGG_SELF_RESOLVE","prompt":str(prompt)[:1000],"actions":actions,"answer":answer,"updated":time.strftime("%Y-%m-%dT%H:%M:%S")}
        try: open(SELF_RESOLVE_STATE,"w",encoding="utf-8").write(json.dumps(state,indent=2))
        except: pass
        return {"ok":True,"answer":answer,"engine":"TGG autonomous local resolver","self_resolved":True,"actions_run":actions,"shell_authority":False}
    answer="TGG gathered the available local evidence and safe actions, but this request still needs an external approval or subjective decision."
    return {"ok":True,"answer":answer,"engine":"TGG autonomous local resolver","self_resolved":False,"actions_run":actions,"shell_authority":False}

class Handler(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control","no-store, no-cache, must-revalidate, max-age=0")
        self.send_header("Pragma","no-cache")
        self.send_header("Expires","0")
        super().end_headers()
    def translate_path(self,path):
        p=super().translate_path(path); rel=os.path.relpath(p,os.getcwd()); return os.path.join(WEB,rel)
    def _json(self,code,obj):
        body=json.dumps(obj).encode(); self.send_response(code); self.send_header("Content-Type","application/json"); self.send_header("Content-Length",str(len(body))); self.end_headers(); self.wfile.write(body)
    def _body(self):
        n=int(self.headers.get("Content-Length","0")); return json.loads(self.rfile.read(n) or b"{}")
    def do_GET(self):
        # TGG_JSON_COMPAT_V12
        path=self.path.split("?",1)[0]

        if path in ("/","/index.html"):
            self.path="/tgg_desktop_v4.html"
            return super().do_GET()

        if path=="/api/status":
            s=status()
            if isinstance(s,dict):
                s=dict(s)
                s.update({
                    "app":"TGG Master Final Local 1.0",
                    "hub_build":"WORKSTATION-COMPAT-V12",
                    "local_hub":"READY",
                    "gateway":"TGG_WORKSTATION",
                    "runner_available":False,
                    "runner_missing":["Legacy Master Final runner is not the active authority; use TGG Workstation actions."],
                    "report_available":os.path.exists(os.path.join(ROOT,"reports","TGG_LOCAL_CERTIFICATION.json")),
                    "compatibility_bridge":"TGG_JSON_COMPAT_V12"
                })
            return self._json(200,s)

        if path=="/api/session":
            return self._json(200,{
                "app":"TGG Master Final Local 1.0",
                "hub_build":"WORKSTATION-COMPAT-V12",
                "token":"TGG-WORKSTATION-COMPAT",
                "gateway":"TGG_WORKSTATION",
                "runner_available":False,
                "runner_missing":["Legacy Master Final runner is not the active authority; use TGG Workstation actions."],
                "compatibility_bridge":"TGG_JSON_COMPAT_V12"
            })

        if path=="/api/live_jobs":
            return self._json(200,live_jobs_state())

        if path=="/api/reconnect":
            return self._json(200,{"ok":True,"result":reconnect_handshake()})

        if path=="/api/actions":
            return self._json(200,{"ok":True,"actions":ACTIONS})

        if path=="/api/report":
            rp=os.path.join(ROOT,"reports","TGG_LOCAL_CERTIFICATION.json")
            if not os.path.exists(rp):
                return self._json(404,{"ok":False,"error":"No legacy local certification report exists.","compatibility_bridge":"TGG_JSON_COMPAT_V12"})
            try:
                return self._json(200,json.load(open(rp,encoding="utf-8-sig")))
            except Exception as e:
                return self._json(500,{"ok":False,"error":"Could not read local certification report","detail":str(e)})

        if path=="/api/pool_qc_state":
            state={"windows":{},"review_complete":False,"lip_sync_gate":"OPEN"}
            try:
                if os.path.exists(POOL_QC_DECISIONS):
                    state=json.load(open(POOL_QC_DECISIONS,encoding="utf-8-sig"))
            except:
                pass
            return self._json(200,state)

        compat_read_actions={
            "recent_activity","autopilot_status","auto_cycle_status","ram_status",
            "unfinished_work","game_analysis","game_status","build_game_status",
            "game_log","browser_status","resource_mode_status","master_console_feed",
            "local_status","system_status","project_status","capacity","live_pulse",
            "ue54_gate","r10_status","health_history","pool_status","pool_qc",
            "gates_status","ltx_status","w08_gate_status","master_checkpoint",
            "evidence_index","verify_release"
        }
        if path.startswith("/api/"):
            action=path[len("/api/"):]
            if action in compat_read_actions:
                return self._json(200,run_action(action))
            return self._json(404,{
                "ok":False,
                "error":"Unknown TGG JSON API route",
                "path":path,
                "compatibility_bridge":"TGG_JSON_COMPAT_V12"
            })

        return super().do_GET()

    def do_POST(self):
        try:
            data=self._body()
            if self.path=="/api/pool_qc_decision":
                wid=str(data.get("window","")).upper().strip(); decision=str(data.get("decision","")).upper().strip()
                allowed_windows={f"W{i:02d}" for i in range(1,9)}; allowed_decisions={"PASS","FAIL","NOT_PERFORMANCE"}
                if wid not in allowed_windows or decision not in allowed_decisions: return self._json(400,{"ok":False,"error":"invalid QC decision"})
                state={"project":"THE POOL","authority":"TGG LOCAL QC","windows":{},"review_complete":False,"lip_sync_gate":"OPEN"}
                try:
                    if os.path.exists(POOL_QC_DECISIONS): state=json.load(open(POOL_QC_DECISIONS,encoding="utf-8-sig"))
                except: pass
                state.setdefault("windows",{})[wid]={"decision":decision,"updated":time.strftime("%Y-%m-%dT%H:%M:%S")}
                all_done=all(f"W{i:02d}" in state["windows"] for i in range(1,9))
                vals=[v.get("decision") for v in state["windows"].values()]
                state["review_complete"]=all_done
                state["lip_sync_gate"]="FAIL" if "FAIL" in vals else ("REVIEW_COMPLETE_NO_FAIL" if all_done else "OPEN")
                state["updated"]=time.strftime("%Y-%m-%dT%H:%M:%S")
                tmp=POOL_QC_DECISIONS+".tmp"; open(tmp,"w",encoding="utf-8").write(json.dumps(state,indent=2)); os.replace(tmp,POOL_QC_DECISIONS)
                return self._json(200,{"ok":True,"state":state})
            if self.path=="/api/action": return self._json(200,run_action(str(data.get("action","")).strip()))
            if self.path not in ("/api/chat","/api/ask"): return self._json(404,{"error":"not found"})
            prompt=str(data.get("prompt","")).strip()
            if not prompt: return self._json(400,{"error":"empty prompt"})
            # Common workstation intents are handled locally by the allowlisted action layer.
            if self.path=="/api/ask":
                q=prompt.lower().strip()
                if q.startswith("action:"): return self._json(200,run_action(q.split(":",1)[1].strip()))
                intent_map=[
                    (("sync everything","sync control","sync workstation"),"sync_control_room"),
                    (("open video studio","open studio","creator studio"),"open_video_studio"),
                    (("open live viewer","live viewer"),"open_live_viewer"),
                    (("open tgg browser","launch tgg browser"),"open_tgg_browser"),
                    (("browser status","tgg browser status"),"browser_status"),
                    (("three pane","three-pane","browser workspace","split browser","tgg browser"),"browser_three_pane"),
                    (("start video ai","start comfy","video ai on","comfy on"),"start_video_ai"),
                    (("stop video ai","stop comfy","video ai off","comfy off"),"stop_video_ai"),
                    (("game status","is the game running","world status"),"game_status"),
                    (("stop game","close game","stop tgg world"),"stop_game"),
                    (("restart game","restart tgg world"),"restart_game"),
                    (("build game","compile game","build tgg world"),"build_game_safe"),
                    (("build status","compile status"),"build_game_status"),
                    (("show game log","game log","world log"),"game_log"),
                    (("open game folder","game folder"),"open_game_folder"),
                    (("launch game","open game","play game"),"launch_game"),
                    (("start autopilot","autopilot on","neo autopilot"),"start_autopilot"),
                    (("stop autopilot","autopilot off"),"stop_autopilot"),
                    (("repair services","fix services","repair tgg"),"repair_services"),
                    (("autopilot status","what is autopilot doing"),"autopilot_status"),
                    (("start auto cycle","auto cycle on","hands off mode"),"start_auto_cycle"),
                    (("stop auto cycle","auto cycle off"),"stop_auto_cycle"),
                    (("auto cycle status","cycle status"),"auto_cycle_status"),
                    (("ram status","tgg ram","memory status","memory pressure"),"ram_status"),
                    (("unfinished work","what is left","what next","remaining tasks"),"unfinished_work"),
                    (("auto next","keep going","do everything"),"auto_next"),
                    (("open device intake","device intake","import iphone","iphone intake"),"open_device_intake"),
                    (("open website","open tgg website","tgg website"),"open_tgg_site"),
                    (("open creator dashboard","creator dashboard"),"open_creator_dashboard"),
                    (("open the pool","the pool viewer","pool viewer"),"open_pool"),
                    (("reconnect","resync","sync back","resume from studio","stream cache expired"),"reconnect_handshake"),
                    (("local status","tgg local status","watchdog status"),"local_status"),
                    (("system status","show system status","how is the system"),"system_status"),
                ]
                for phrases,act in intent_map:
                    if any(x in q for x in phrases): return self._json(200,run_action(act))
                resolved=resolve_question(prompt)
                if resolved: return self._json(200,resolved)
            return self._json(200,autonomous_resolve(prompt))
        except Exception as e: return self._json(503,{"ok":False,"error":str(e)})
    def log_message(self,fmt,*args): pass

os.chdir(WEB)
ThreadingHTTPServer(("127.0.0.1",8766),Handler).serve_forever()




