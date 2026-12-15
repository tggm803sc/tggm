"""Bounded, local-only startup for the disposable Chrome guest."""
import json
import re
import subprocess
import sys
import time
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path

url,out=sys.argv[1],Path(sys.argv[2])
assert url=="http://127.0.0.1:4173/game-studio/index.html?android-reconnect-test=1"
chrome="com.android.chrome"
serial="emulator-5554"

def adb(*args):
    return subprocess.run(["adb","-s",serial,*args],capture_output=True,timeout=12,check=True).stdout

def endpoint(path):
    with urllib.request.urlopen("http://127.0.0.1:9223"+path,timeout=2) as response:
        return json.load(response)

def start():
    # No login or sync. This is a plain local browser intent, not a relay.
    print(adb("shell","am","start","-a","android.intent.action.VIEW","-d",url,"-p",chrome).decode(),flush=True)

start()
deadline=time.monotonic()+78
clicked=set()
while time.monotonic()<deadline:
    try:
        info=endpoint("/json/version")
        tabs=endpoint("/json/list")
        if any(tab.get("url","").startswith(url) for tab in tabs):
            ua=info.get("User-Agent","")
            assert "Android" in ua, info.get("Browser")
            (out/"android-native-chrome-start.json").write_text(json.dumps({
                "serial":serial,"app":chrome,"browser":info.get("Browser"),"ua":ua,"localGameTab":True,
            },indent=2))
            print("NATIVE_ANDROID_CHROME_GAME_TAB",info.get("Browser"),flush=True)
            break
    except (OSError,ValueError):
        pass
    try:
        activity=adb("shell","dumpsys","activity","activities").decode(errors="replace")
        if not any(chrome in line for line in activity.splitlines()
                   if "topResumedActivity" in line or "mResumedActivity" in line):
            time.sleep(2)
            continue
        adb("shell","uiautomator","dump","/sdcard/tgg-qa-ui.xml")
        tree=ET.fromstring(adb("exec-out","cat","/sdcard/tgg-qa-ui.xml"))
        # Only opt-out buttons on the guest's Chrome UI. Never sign in,
        # accept a profile, or activate additional permissions.
        for node in tree.iter("node"):
            label=node.get("text","").strip().lower()
            if node.get("package")!=chrome or label in clicked or label not in {
                "use without an account","continue without an account","no thanks","not now",
            }:
                continue
            bounds=[int(n) for n in re.findall(r"\d+",node.attrib["bounds"])]
            if len(bounds)==4:
                x=(bounds[0]+bounds[2])//2;y=(bounds[1]+bounds[3])//2
                adb("shell","input","tap",str(x),str(y))
                clicked.add(label)
                print("Chrome opt-out control:",label,flush=True)
                start()
                break
    except (subprocess.SubprocessError,ET.ParseError):
        pass
    time.sleep(2)
else:
    (out/"android-chrome-start-blocker.txt").write_text(
        "Android launched Chrome, but the local game tab did not become inspectable in the bounded run. No desktop fallback or sign-in used.\n")
    raise SystemExit("Android Chrome local game tab unavailable")
