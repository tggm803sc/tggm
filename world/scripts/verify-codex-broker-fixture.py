"""Windows-only developer test: disposable real native fixture + Connect + Codex.
Requires exact source checkout paths, explicitly compiled fixture-only executable.
Never connects to an installed service; all credentials synthetic, not persisted.
"""
import argparse
import concurrent.futures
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
    exe=Path(args.fixture).resolve(); connect=Path(args.connect).resolve(); client=Path(args.client).resolve()
    if exe.name!='TGG-Engine-Studio-Broker-Fixture.exe' or not exe.is_file() or connect.name!='server.mjs' or client.name!='TGG-Codex-Broker-Fixture.test.exe':
        raise RuntimeError('Exact test-build entry and source modules required')
    with socket.socket() as probe:
        probe.bind(('127.0.0.1',0)); port=probe.getsockname()[1]
    if port in (10050,10052,3002,42072): raise RuntimeError('Installed service ports forbidden')
    origin=f'http://127.0.0.1:{port}'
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
            manifest={'schema':'tgg.connect.adapter.v1','adapter_id':'tgg-codex','display_name':'Synthetic Codex fixture','version':'1','runtime':'local','capabilities':['input-lab.ipc.request'],'auth_modes':['scoped-adapter-token'],'scopes':['input-lab:request'],'limits':{}}
            api('/v1/adapters',master,manifest,201)
            cred=api('/v1/credentials',master,{'adapter_id':'tgg-codex','scopes':['input-lab:request'],'projects':['input-lab-fixture']},201)
            token=cred['token']; cred_id=cred['credential']['id']
            native=subprocess.Popen([str(exe),'--verify-virtual-pad-broker'],cwd=exe.parent,stdin=subprocess.DEVNULL,stdout=subprocess.PIPE,stderr=subprocess.DEVNULL)
            with concurrent.futures.ThreadPoolExecutor(max_workers=1) as pool:
                future=pool.submit(native.stdout.readline)
                try:raw=future.result(timeout=10)
                except concurrent.futures.TimeoutError:
                    native.terminate();raise RuntimeError('Native own-window ticket unavailable') from None
            if not 0<len(raw)<1024:raise RuntimeError('Native fixture ticket unavailable')
            ticket=json.loads(raw);session=ticket['session']
            paired=api('/v1/input-lab-ipc/pair',master,{'ticket':ticket,'adapter_id':'tgg-codex','credential_id':cred_id},201)
            if paired['session']['state']!='paired_view_only' or 'capability' in paired['session']:raise RuntimeError('Pairing was not view-only')
            # Private synthetic credential/session over redirected stdin to the
            # test-only Go requester; no CLI argument, file or logged token.
            result=subprocess.run([str(client),'-test.run','^TestActualCodexBroker$','-test.v'],cwd=client.parent, input=json.dumps({'port':port,'session':session,'credential':cred_id,'token':token}),text=True,stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,timeout=66,creationflags=subprocess.CREATE_NO_WINDOW,env={**os.environ,'TGG_EXPLICIT_CODEX_BROKER_FIXTURE':'1'})
            if result.returncode != 0:raise RuntimeError('Go Codex receipt proof failed')
            lines=[line for line in result.stdout.splitlines() if line.startswith('CODEX_FIXTURE_RECEIPT ')]
            if len(lines)!=1:raise RuntimeError('Go Codex fixture receipt missing')
            receipt=json.loads(lines[0].split(' ',1)[1])
            if native.wait(timeout=8)!=0:raise RuntimeError('Native fixture verification did not pass')
            if receipt!={'actions':10,'valueMatch':True,'pointerTarget':True,'renderPixelChanged':True,'replayRejected':True}:raise RuntimeError('Codex fixture proof mismatch')
            print(json.dumps({'schema':'tgg.input-lab.codex-combined-fixture.v1','passed':True,'nativeExit':0,'syntheticOnly':True,'ownerPairViewOnly':True,'globalInput':False,'realOwnerGrant':False,**receipt}))
        finally:
            for p in (native,broker):
                if p is not None and p.poll() is None:
                    p.terminate();p.wait(timeout=5)

if __name__=='__main__':
    ap=argparse.ArgumentParser();ap.add_argument('--fixture',required=True);ap.add_argument('--connect',required=True);ap.add_argument('--client',required=True)
    try:run(ap.parse_args())
    except Exception as error:
        # No raw credentials, ticket or HTTP response data in output.
        print('HOLD: '+type(error).__name__,file=sys.stderr);sys.exit(1)
