"""Windows-only developer test: disposable real native fixture + Connect + Astro.
Requires exact source checkout paths, explicitly compiled fixture-only executable.
Never connects to an installed service; all credentials synthetic, not persisted.
"""
import argparse
import concurrent.futures
import importlib.util
import json
import os
from pathlib import Path
import secrets
import socket
import subprocess
import sys
import tempfile
import time
from urllib.request import Request, ProxyHandler, HTTPRedirectHandler, build_opener

class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs): return None

def run(args):
    if os.name!='nt': raise RuntimeError('Windows own-window fixture only')
    exe=Path(args.fixture).resolve(); connect=Path(args.connect).resolve(); astro=Path(args.astro).resolve()
    if exe.name!='TGG-Engine-Studio-Broker-Fixture.exe' or not exe.is_file() or connect.name!='server.mjs' or astro.name!='input_lab_ipc.py':
        raise RuntimeError('Exact test-build entry and source modules required')
    spec=importlib.util.spec_from_file_location('test_astro_ipc',astro); helper=importlib.util.module_from_spec(spec);spec.loader.exec_module(helper)
    with socket.socket() as probe:
        probe.bind(('127.0.0.1',0)); port=probe.getsockname()[1]
    if port in (10050,10052,3002,42072): raise RuntimeError('Installed service ports forbidden')
    origin=f'http://127.0.0.1:{port}'; helper.ORIGIN=origin # Test-only override; production helper has fixed origin.
    master='synthetic-test-'+secrets.token_urlsafe(32)
    opener=build_opener(ProxyHandler({}),NoRedirect())
    def api(path,token=None,body=None,status=200):
        headers={'Content-Type':'application/json'}
        if token:headers['Authorization']='Bearer '+token
        data=json.dumps(body).encode() if body is not None else None
        with opener.open(Request(origin+path,data=data,headers=headers),timeout=5) as response:
            if response.status!=status:raise RuntimeError('Unexpected synthetic broker status')
            return json.loads(response.read(16384))
    broker=native=None
    with tempfile.TemporaryDirectory(prefix='tgg-ipc-broker-fixture-') as data:
        env={**os.environ,'TGG_CONNECT_HOST':'127.0.0.1','TGG_CONNECT_PORT':str(port),'TGG_CONNECT_DATA':data,'TGG_CONNECT_TOKEN':master,'TGG_INPUT_LAB_IPC':'1','TGG_SKYDRIVE':'0'}
        # Remove inherited app-specific configuration other than the fixture values.
        env={k:v for k,v in env.items() if not k.startswith('TGG_') or k in {'TGG_CONNECT_HOST','TGG_CONNECT_PORT','TGG_CONNECT_DATA','TGG_CONNECT_TOKEN','TGG_INPUT_LAB_IPC','TGG_SKYDRIVE'}}
        try:
            broker=subprocess.Popen(['node',str(connect)],env=env,cwd=connect.parent,stdin=subprocess.DEVNULL,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,creationflags=subprocess.CREATE_NO_WINDOW)
            for _ in range(80):
                try: api('/health');break
                except OSError:
                    if broker.poll() is not None:raise RuntimeError('Synthetic broker exited') from None
                    time.sleep(.1)
            else:raise RuntimeError('Synthetic broker unavailable')
            manifest={'schema':'tgg.connect.adapter.v1','adapter_id':'tgg-astro','display_name':'Synthetic Astro fixture','version':'1','runtime':'local','capabilities':['input-lab.ipc.request'],'auth_modes':['scoped-adapter-token'],'scopes':['input-lab:request'],'limits':{}}
            api('/v1/adapters',master,manifest,201)
            cred=api('/v1/credentials',master,{'adapter_id':'tgg-astro','scopes':['input-lab:request'],'projects':['input-lab-fixture']},201)
            token=cred['token']; cred_id=cred['credential']['id']
            native=subprocess.Popen([str(exe),'--verify-virtual-pad-broker'],cwd=exe.parent,stdin=subprocess.DEVNULL,stdout=subprocess.PIPE,stderr=subprocess.DEVNULL)
            with concurrent.futures.ThreadPoolExecutor(max_workers=1) as pool:
                future=pool.submit(native.stdout.readline)
                try:raw=future.result(timeout=10)
                except concurrent.futures.TimeoutError:
                    native.terminate();raise RuntimeError('Native own-window ticket unavailable') from None
            if not 0<len(raw)<1024:raise RuntimeError('Native fixture ticket unavailable')
            ticket=json.loads(raw);session=ticket['session']
            paired=api('/v1/input-lab-ipc/pair',master,{'ticket':ticket,'adapter_id':'tgg-astro','credential_id':cred_id},201)
            if paired['session']['state']!='paired_view_only' or 'capability' in paired['session']:raise RuntimeError('Pairing was not view-only')
            # Exact actual Astro helper performs the sole request and receipt check.
            receipt=helper.request_fixed_sample(session,requester_token=token,credential_id=cred_id)
            if native.wait(timeout=8)!=0:raise RuntimeError('Native fixture verification did not pass')
            try:helper.request_fixed_sample(session,requester_token=token,credential_id=cred_id)
            except helper.LabHeld:pass
            else:raise RuntimeError('Replay unexpectedly accepted')
            print(json.dumps({'schema':'tgg.input-lab.combined-fixture.v1','passed':True,'nativeExit':0,'syntheticOnly':True,'actions':receipt['actions'],'valueMatch':receipt['value_match'],'pointerTarget':receipt['pointer_target'],'renderPixelChanged':receipt['render_pixel_changed'],'ownerPairViewOnly':True,'replayRejected':True,'globalInput':False,'realOwnerGrant':False}))
        finally:
            for p in (native,broker):
                if p is not None and p.poll() is None:
                    p.terminate();p.wait(timeout=5)

if __name__=='__main__':
    ap=argparse.ArgumentParser();ap.add_argument('--fixture',required=True);ap.add_argument('--connect',required=True);ap.add_argument('--astro',required=True)
    try:run(ap.parse_args())
    except Exception as error:
        # No raw credentials, ticket or HTTP response data in output.
        print('HOLD: '+type(error).__name__,file=sys.stderr);sys.exit(1)
