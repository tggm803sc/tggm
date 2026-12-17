"""Run the existing local agent once; Windows owns process restart."""
import ctypes
import os
import runpy
from pathlib import Path

kernel = ctypes.WinDLL('kernel32', use_last_error=True)
kernel.CreateMutexW.argtypes = [ctypes.c_void_p, ctypes.c_bool, ctypes.c_wchar_p]
kernel.CreateMutexW.restype = ctypes.c_void_p
handle = kernel.CreateMutexW(None, False, 'Local\\TGGNativeLiveBridgeReconnectV1')
if not handle:
    raise ctypes.WinError(ctypes.get_last_error())
if ctypes.get_last_error() == 183:
    raise SystemExit(0)
root = Path(os.environ['LOCALAPPDATA']) / 'TGG' / 'LiveBridge'
runpy.run_path(str(root / 'tgg_livebridge_agent.py'), run_name='__main__')
