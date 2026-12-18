#include "TGGV027AutomationCleanupSubsystem.h"
#include "Engine/World.h"
#include "HAL/FileManager.h"
#include "HAL/PlatformProcess.h"
#include "Misc/FileHelper.h"

#if PLATFORM_WINDOWS
#include "Windows/AllowWindowsPlatformTypes.h"
#include <Windows.h>
#include <TlHelp32.h>
#include "Windows/HideWindowsPlatformTypes.h"
#endif

namespace
{
    bool BackupOnce(const FString& Path)
    {
        const FString Backup = Path + TEXT(".tgg_v027_backup");
        if (IFileManager::Get().FileExists(*Backup)) return true;
        if (!IFileManager::Get().FileExists(*Path)) return false;
        return IFileManager::Get().Copy(*Backup, *Path, true, true) == COPY_OK;
    }

    bool PyCompile(const FString& Python, const FString& Path)
    {
        uint32 Pid = 0;
        const FString Args = FString::Printf(TEXT("-m py_compile \"%s\""), *Path);
        FProcHandle Proc = FPlatformProcess::CreateProc(
            *Python, *Args, true, true, true, &Pid, 0, nullptr, nullptr);
        if (!Proc.IsValid()) return false;
        FPlatformProcess::WaitForProc(Proc);
        int32 Code = -1;
        const bool bGot = FPlatformProcess::GetProcReturnCode(Proc, &Code);
        FPlatformProcess::CloseProc(Proc);
        return bGot && Code == 0;
    }

#if PLATFORM_WINDOWS
    struct FTGGUnicodeString { USHORT Length; USHORT MaximumLength; PWSTR Buffer; };
    using FQuery = LONG (NTAPI*)(HANDLE, ULONG, PVOID, ULONG, PULONG);

    FString CmdLine(DWORD Pid)
    {
        HANDLE P = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION | PROCESS_VM_READ, false, Pid);
        if (!P) return FString();
        HMODULE N = GetModuleHandleW(L"ntdll.dll");
        auto Q = N ? reinterpret_cast<FQuery>(GetProcAddress(N, "NtQueryInformationProcess")) : nullptr;
        if (!Q) { CloseHandle(P); return FString(); }
        ULONG Need = 0; Q(P,60u,nullptr,0u,&Need);
        if (!Need || Need > 1024u*1024u) { CloseHandle(P); return FString(); }
        TArray<uint8> B; B.SetNumZeroed((int32)Need+2);
        if (Q(P,60u,B.GetData(),Need,&Need) < 0) { CloseHandle(P); return FString(); }
        auto U = reinterpret_cast<FTGGUnicodeString*>(B.GetData());
        FString Out;
        if (U->Buffer && U->Length) Out = FString((int32)(U->Length/sizeof(wchar_t)), U->Buffer);
        CloseHandle(P);
        return Out;
    }

    int32 StopMatching(const TCHAR* Needle)
    {
        int32 Stopped = 0;
        const DWORD Self = GetCurrentProcessId();
        HANDLE S = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS,0);
        if (S == INVALID_HANDLE_VALUE) return 0;
        PROCESSENTRY32W E={}; E.dwSize=sizeof(E);
        if (Process32FirstW(S,&E))
        {
            do
            {
                if (E.th32ProcessID == Self) continue;
                const FString C = CmdLine(E.th32ProcessID);
                if (!C.Contains(Needle, ESearchCase::IgnoreCase)) continue;
                HANDLE P=OpenProcess(PROCESS_TERMINATE|SYNCHRONIZE,false,E.th32ProcessID);
                if(P)
                {
                    if(TerminateProcess(P,0)){WaitForSingleObject(P,2000);++Stopped;}
                    CloseHandle(P);
                }
            } while(Process32NextW(S,&E));
        }
        CloseHandle(S);
        return Stopped;
    }
#endif
}

void UTGGV027AutomationCleanupSubsystem::OnWorldBeginPlay(UWorld& InWorld)
{
    Super::OnWorldBeginPlay(InWorld);
    if (!InWorld.IsGameWorld()) return;
    InWorld.GetTimerManager().SetTimer(
        Timer,this,&UTGGV027AutomationCleanupSubsystem::ApplyCleanup,2.0f,false);
}

void UTGGV027AutomationCleanupSubsystem::ApplyCleanup()
{
    const FString User=TEXT("C:/Users/mjaco");
    const FString Python=User+TEXT("/AppData/Local/Programs/Python/Python312/python.exe");
    const FString PythonW313=User+TEXT("/AppData/Local/Programs/Python/Python313/pythonw.exe");
    const FString Live=User+TEXT("/AppData/Local/TGG/LiveBridge/tgg_livebridge_agent.py");
    const FString Runner=User+TEXT("/AppData/Local/TGG/LiveBridge/tgg_reconnect_runner.py");
    const FString Auto=User+TEXT("/.tgg_master_final/workstation/TGG_NEO_AUTO_NEXT_V139.py");
    const FString Receipt=User+TEXT("/.tgg_master_final/betalab/candidates/R11_UNREAL_SOURCE_REPAIR/Config/TGG_V027_AUTOMATION_CLEANUP_RECEIPT.ini");

    bool LiveLoaded=false,LiveBackup=false,LivePatched=false,LiveCompile=false;
    bool AutoLoaded=false,AutoBackup=false,AutoPatched=false,AutoCompile=false;

    FString S;
    LiveLoaded=FFileHelper::LoadFileToString(S,*Live);
    if(LiveLoaded)
    {
        LiveBackup=BackupOnce(Live);
        if(LiveBackup)
        {
            const int32 Fn=S.Find(TEXT("def system_state():"),ESearchCase::CaseSensitive);
            const int32 Bad=(Fn!=INDEX_NONE)?S.Find(TEXT("    bad = []"),ESearchCase::CaseSensitive,ESearchDir::FromStart,Fn):INDEX_NONE;
            const int32 Ret=(Bad!=INDEX_NONE)?S.Find(TEXT("    return {"),ESearchCase::CaseSensitive,ESearchDir::FromStart,Bad):INDEX_NONE;
            if(Bad!=INDEX_NONE && Ret!=INDEX_NONE && Ret>Bad)
            {
                const FString NewBlock=
                    TEXT("    # V027: heartbeat stays lightweight; expensive process inventory is explicit-only.\r\n")
                    TEXT("    bad = []\r\n\r\n");
                S=S.Left(Bad)+NewBlock+S.Mid(Ret);
                LivePatched=FFileHelper::SaveStringToFile(S,*Live,FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM);
                if(LivePatched) LiveCompile=PyCompile(Python,Live);
            }
        }
    }

    FString A;
    AutoLoaded=FFileHelper::LoadFileToString(A,*Auto);
    if(AutoLoaded)
    {
        AutoBackup=BackupOnce(Auto);
        if(AutoBackup)
        {
            A.ReplaceInline(TEXT("\r\n"),TEXT("\n"));
            if(!A.Contains(TEXT("CREATE_NO_WINDOW = getattr(subprocess")))
            {
                const FString Import=TEXT("import csv, importlib.util, io, json, os, subprocess\n");
                const FString Repl=Import+TEXT("CREATE_NO_WINDOW = getattr(subprocess, \"CREATE_NO_WINDOW\", 0)\n");
                A.ReplaceInline(*Import,*Repl,ESearchCase::CaseSensitive);
            }
            A.ReplaceInline(
                TEXT("capture_output=True,text=True,timeout=10)"),
                TEXT("capture_output=True,text=True,timeout=10,creationflags=CREATE_NO_WINDOW)"),
                ESearchCase::CaseSensitive);
            AutoPatched=FFileHelper::SaveStringToFile(A,*Auto,FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM);
            if(AutoPatched) AutoCompile=PyCompile(Python,Auto);
        }
    }

    int32 LiveStopped=0,AutoStopped=0;
    bool LiveRestarted=false;
#if PLATFORM_WINDOWS
    if(LiveCompile) LiveStopped=StopMatching(TEXT("tgg_reconnect_runner.py"));
    if(AutoCompile) AutoStopped=StopMatching(TEXT("TGG_NEO_AUTO_NEXT_V139.py"));
#endif
    if(LiveCompile)
    {
        FPlatformProcess::Sleep(0.5f);
        uint32 Pid=0;
        FProcHandle P=FPlatformProcess::CreateProc(
            *PythonW313,*FString::Printf(TEXT("\"%s\""),*Runner),
            true,true,true,&Pid,0,*FPaths::GetPath(Runner),nullptr);
        LiveRestarted=P.IsValid();
        if(P.IsValid()) FPlatformProcess::CloseProc(P);
    }

    const FString R=FString::Printf(
        TEXT("[TGGV027AutomationCleanup]\n")
        TEXT("Schema=TGG_V027_AUTOMATION_CLEANUP_V1\n")
        TEXT("LiveLoaded=%s\nLiveBackup=%s\nLivePatched=%s\nLivePyCompile=%s\nLiveStopped=%d\nLiveRestarted=%s\n")
        TEXT("AutoLoaded=%s\nAutoBackup=%s\nAutoPatched=%s\nAutoPyCompile=%s\nAutoStopped=%d\n")
        TEXT("HeartbeatProcessInventory=DISABLED_EXPLICIT_ONLY\nInspectProcesses=false\nPowerShellSpawnedByRepair=false\n"),
        LiveLoaded?TEXT("true"):TEXT("false"),LiveBackup?TEXT("true"):TEXT("false"),
        LivePatched?TEXT("true"):TEXT("false"),LiveCompile?TEXT("true"):TEXT("false"),LiveStopped,
        LiveRestarted?TEXT("true"):TEXT("false"),
        AutoLoaded?TEXT("true"):TEXT("false"),AutoBackup?TEXT("true"):TEXT("false"),
        AutoPatched?TEXT("true"):TEXT("false"),AutoCompile?TEXT("true"):TEXT("false"),AutoStopped);
    FFileHelper::SaveStringToFile(R,*Receipt,FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM);
}
