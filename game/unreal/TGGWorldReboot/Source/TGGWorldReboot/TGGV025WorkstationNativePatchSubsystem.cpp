#include "TGGV025WorkstationNativePatchSubsystem.h"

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
#if PLATFORM_WINDOWS
    struct FTGGUnicodeString
    {
        USHORT Length;
        USHORT MaximumLength;
        PWSTR Buffer;
    };

    using FTGGNtQueryInformationProcess = LONG (NTAPI*)(
        HANDLE, ULONG, PVOID, ULONG, PULONG);

    FString ReadCommandLine(HANDLE Process)
    {
        HMODULE Ntdll = ::GetModuleHandleW(L"ntdll.dll");
        if (!Ntdll) return TEXT("");

        auto Query = reinterpret_cast<FTGGNtQueryInformationProcess>(
            ::GetProcAddress(Ntdll, "NtQueryInformationProcess"));
        if (!Query) return TEXT("");

        ULONG Needed = 0;
        Query(Process, 60u, nullptr, 0u, &Needed);
        if (Needed == 0u || Needed > (1024u * 1024u)) return TEXT("");

        TArray<uint8> Buffer;
        Buffer.SetNumZeroed(static_cast<int32>(Needed + 2u));

        if (Query(Process, 60u, Buffer.GetData(), Needed, &Needed) < 0)
        {
            return TEXT("");
        }

        const FTGGUnicodeString* Unicode =
            reinterpret_cast<const FTGGUnicodeString*>(Buffer.GetData());

        if (!Unicode->Buffer || Unicode->Length == 0u) return TEXT("");

        return FString(
            static_cast<int32>(Unicode->Length / sizeof(wchar_t)),
            Unicode->Buffer);
    }

    DWORD FindWorkstationPid()
    {
        HANDLE Snapshot =
            ::CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0u);

        if (Snapshot == INVALID_HANDLE_VALUE) return 0u;

        PROCESSENTRY32W Entry = {};
        Entry.dwSize = sizeof(PROCESSENTRY32W);

        DWORD Result = 0u;

        if (::Process32FirstW(Snapshot, &Entry))
        {
            do
            {
                const FString Name(Entry.szExeFile);
                if (!Name.Contains(TEXT("python"), ESearchCase::IgnoreCase))
                {
                    continue;
                }

                HANDLE Process = ::OpenProcess(
                    PROCESS_QUERY_LIMITED_INFORMATION | PROCESS_VM_READ,
                    0,
                    Entry.th32ProcessID);

                if (!Process) continue;

                const FString Cmd = ReadCommandLine(Process);
                ::CloseHandle(Process);

                if (Cmd.Contains(TEXT("tgg_workstation.py"), ESearchCase::IgnoreCase))
                {
                    Result = Entry.th32ProcessID;
                    break;
                }
            }
            while (::Process32NextW(Snapshot, &Entry));
        }

        ::CloseHandle(Snapshot);
        return Result;
    }

    bool StopPid(DWORD Pid)
    {
        if (Pid == 0u) return true;

        HANDLE Process = ::OpenProcess(PROCESS_TERMINATE, 0, Pid);
        if (!Process) return false;

        const bool bOk = ::TerminateProcess(Process, 0u) != 0;
        ::CloseHandle(Process);
        return bOk;
    }
#endif

    bool BackupOnce(const FString& Path)
    {
        const FString Backup = Path + TEXT(".tgg_v025_native_backup");
        if (IFileManager::Get().FileExists(*Backup)) return true;
        if (!IFileManager::Get().FileExists(*Path)) return false;
        return IFileManager::Get().Copy(*Backup, *Path, true, true) == COPY_OK;
    }
}

void UTGGV025WorkstationNativePatchSubsystem::OnWorldBeginPlay(UWorld& InWorld)
{
    Super::OnWorldBeginPlay(InWorld);

    if (!InWorld.IsGameWorld()) return;

    InWorld.GetTimerManager().SetTimer(
        PatchTimer,
        this,
        &UTGGV025WorkstationNativePatchSubsystem::ApplyPatch,
        2.0f,
        false);
}

void UTGGV025WorkstationNativePatchSubsystem::ApplyPatch()
{
    const FString User = TEXT("C:/Users/mjaco");
    const FString Path =
        User + TEXT("/.tgg_master_final/workstation/tgg_workstation.py");
    const FString Python =
        User + TEXT("/AppData/Local/Programs/Python/Python312/python.exe");
    const FString WorkstationDir =
        User + TEXT("/.tgg_master_final/workstation");
    const FString ReceiptPath =
        User + TEXT("/.tgg_master_final/betalab/candidates/R11_UNREAL_SOURCE_REPAIR/Config/TGG_V025_WORKSTATION_NATIVE_PATCH_RECEIPT.ini");

    FString Receipt =
        TEXT("[TGGV025WorkstationNativePatch]\n")
        TEXT("Schema=TGG_V025_WORKSTATION_NATIVE_PATCH_V1\n")
        TEXT("PowerShellSpawned=false\n")
        TEXT("InspectProcesses=false\n");

    FString Source;
    if (!FFileHelper::LoadFileToString(Source, *Path))
    {
        Receipt += TEXT("Loaded=false\n");
        FFileHelper::SaveStringToFile(Receipt, *ReceiptPath);
        return;
    }

    Receipt += TEXT("Loaded=true\n");

    if (!BackupOnce(Path))
    {
        Receipt += TEXT("Backup=false\n");
        FFileHelper::SaveStringToFile(Receipt, *ReceiptPath);
        return;
    }

    Receipt += TEXT("Backup=true\n");

    Source.ReplaceInline(TEXT("\r\n"), TEXT("\n"));

    const FString RunMarker =
        TEXT("    return subprocess.run(args, **kwargs)\n\ntry:");

    const FString RunReplacement =
        TEXT("    return subprocess.run(args, **kwargs)\n\n")
        TEXT("def _pid_alive(pid):\n")
        TEXT("    try:\n")
        TEXT("        h=ctypes.windll.kernel32.OpenProcess(0x1000, False, int(pid))\n")
        TEXT("        if not h: return False\n")
        TEXT("        ctypes.windll.kernel32.CloseHandle(h); return True\n")
        TEXT("    except Exception: return False\n\n")
        TEXT("def _task_count(image):\n")
        TEXT("    try:\n")
        TEXT("        r=_run_hidden(['tasklist','/FI',f'IMAGENAME eq {image}','/FO','CSV','/NH'],capture_output=True,text=True,timeout=5)\n")
        TEXT("        return sum(1 for line in (r.stdout or '').splitlines() if line.lower().startswith(('\\\"'+image.lower()+'\\\"')))\n")
        TEXT("    except Exception: return 0\n\ntry:");

    const bool bHelperFound = Source.Contains(RunMarker);
    if (bHelperFound)
    {
        Source.ReplaceInline(*RunMarker, *RunReplacement, ESearchCase::CaseSensitive);
    }
    if (!bHelperFound && !Source.Contains(TEXT("def _pid_alive(pid):")))
    {
        Receipt += TEXT("HelperPatch=false\n");
    }
    else
    {
        Receipt += TEXT("HelperPatch=true\n");
    }

    const FString BrowserOld =
        TEXT("    count=0\n")
        TEXT("    title=\"\"\n")
        TEXT("    try:\n")
        TEXT("        ps=(\"$r='\"+TGG_BROWSER_APP.replace(\"'\",\"''\")+\"'; \"\n")
        TEXT("            \"$p=@(Get-CimInstance Win32_Process -Filter \\\"Name='electron.exe'\\\" | Where-Object { $_.CommandLine -like ('*'+$r+'*') -and $_.CommandLine -notmatch '--type=' }); \"\n")
        TEXT("            \"$v=@($p | ForEach-Object { Get-Process -Id $_.ProcessId -ErrorAction SilentlyContinue } | Where-Object { $_.MainWindowHandle -ne 0 }); \"\n")
        TEXT("            \"[pscustomobject]@{count=$v.Count;title=($v|Select-Object -First 1 -ExpandProperty MainWindowTitle)}|ConvertTo-Json -Compress\")\n")
        TEXT("        r=_run_hidden([\"powershell.exe\",\"-NoProfile\",\"-Command\",ps],capture_output=True,text=True,timeout=6)\n")
        TEXT("        row=json.loads((r.stdout or '{}').strip().splitlines()[-1] or '{}')\n")
        TEXT("        count=int(row.get('count',0) or 0); title=str(row.get('title','') or '')\n")
        TEXT("    except: pass\n");

    const FString BrowserNew =
        TEXT("    count=_task_count('electron.exe')\n")
        TEXT("    title='TGG Browser' if count else ''\n");

    const bool bBrowserFound = Source.Contains(BrowserOld);
    if (bBrowserFound) Source.ReplaceInline(*BrowserOld, *BrowserNew);
    Receipt += FString::Printf(TEXT("BrowserProbeReplaced=%s\n"), bBrowserFound ? TEXT("true") : TEXT("false"));

    const FString GameOld =
        TEXT("def _tggworld_process_count():\n")
        TEXT("    try:\n")
        TEXT("        p=_run_hidden([\"powershell.exe\",\"-NoProfile\",\"-Command\",\"@(Get-Process TGGWorld -ErrorAction SilentlyContinue).Count\"],capture_output=True,text=True,timeout=5)\n")
        TEXT("        return int((p.stdout or \"0\").strip().splitlines()[-1] or 0)\n")
        TEXT("    except: return 0\n");

    const FString GameNew =
        TEXT("def _tggworld_process_count():\n")
        TEXT("    return _task_count('TGGWorld.exe') + _task_count('TGGWorldReboot.exe')\n");

    const bool bGameFound = Source.Contains(GameOld);
    if (bGameFound) Source.ReplaceInline(*GameOld, *GameNew);
    Receipt += FString::Printf(TEXT("GameProbeReplaced=%s\n"), bGameFound ? TEXT("true") : TEXT("false"));

    int32 PidChecks = 0;
    const TArray<FString> PidCheckNeedles = {
        TEXT("running=_run_hidden([\"powershell.exe\",\"-NoProfile\",\"-Command\",f\"if(Get-Process -Id {pid} -ErrorAction SilentlyContinue){exit 0}else{exit 1}\"],timeout=5).returncode==0"),
        TEXT("running = _run_hidden([\"powershell.exe\",\"-NoProfile\",\"-Command\",f\"if(Get-Process -Id {pid} -ErrorAction SilentlyContinue){exit 0}else{exit 1}\"],timeout=5).returncode==0")
    };

    for (const FString& Needle : PidCheckNeedles)
    {
        while (Source.Contains(Needle))
        {
            Source.ReplaceInline(*Needle, TEXT("running=_pid_alive(pid)"));
            ++PidChecks;
        }
    }

    Receipt += FString::Printf(TEXT("PidChecksReplaced=%d\n"), PidChecks);

    const FString StopGameOld =
        TEXT("_run_hidden([\"powershell.exe\",\"-NoProfile\",\"-Command\",\"Get-Process TGGWorld -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue\"],capture_output=True,text=True,timeout=8)");

    const FString StopGameNew =
        TEXT("_run_hidden([\"taskkill.exe\",\"/IM\",\"TGGWorld.exe\",\"/T\",\"/F\"],capture_output=True,text=True,timeout=8); _run_hidden([\"taskkill.exe\",\"/IM\",\"TGGWorldReboot.exe\",\"/T\",\"/F\"],capture_output=True,text=True,timeout=8)");

    const bool bStopGameFound = Source.Contains(StopGameOld);
    if (bStopGameFound) Source.ReplaceInline(*StopGameOld, *StopGameNew);
    Receipt += FString::Printf(TEXT("StopGameReplaced=%s\n"), bStopGameFound ? TEXT("true") : TEXT("false"));

    const bool bWritten = FFileHelper::SaveStringToFile(
        Source,
        *Path,
        FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM);

    Receipt += FString::Printf(TEXT("Written=%s\n"), bWritten ? TEXT("true") : TEXT("false"));

    if (!bWritten)
    {
        FFileHelper::SaveStringToFile(Receipt, *ReceiptPath);
        return;
    }

    uint32 CompilePid = 0;
    FProcHandle CompileProc = FPlatformProcess::CreateProc(
        *Python,
        *FString::Printf(TEXT("-m py_compile \"%s\""), *Path),
        true,
        true,
        true,
        &CompilePid,
        0,
        nullptr,
        nullptr);

    bool bCompileOk = false;
    if (CompileProc.IsValid())
    {
        FPlatformProcess::WaitForProc(CompileProc);
        int32 ReturnCode = -1;
        if (FPlatformProcess::GetProcReturnCode(CompileProc, &ReturnCode))
        {
            bCompileOk = (ReturnCode == 0);
            Receipt += FString::Printf(TEXT("PyCompileExitCode=%d\n"), ReturnCode);
        }
        FPlatformProcess::CloseProc(CompileProc);
    }

    Receipt += FString::Printf(TEXT("PyCompilePass=%s\n"), bCompileOk ? TEXT("true") : TEXT("false"));

    if (!bCompileOk)
    {
        const FString Backup = Path + TEXT(".tgg_v025_native_backup");
        IFileManager::Get().Copy(*Path, *Backup, true, true);
        Receipt += TEXT("RollbackApplied=true\n");
        FFileHelper::SaveStringToFile(Receipt, *ReceiptPath);
        return;
    }

#if PLATFORM_WINDOWS
    const DWORD OldPid = FindWorkstationPid();
    Receipt += FString::Printf(TEXT("OldPID=%lu\n"), OldPid);

    const bool bStopped = StopPid(OldPid);
    Receipt += FString::Printf(TEXT("OldStopped=%s\n"), bStopped ? TEXT("true") : TEXT("false"));

    FPlatformProcess::Sleep(0.5f);

    uint32 NewPid = 0;
    FProcHandle NewProc = FPlatformProcess::CreateProc(
        *Python,
        *FString::Printf(TEXT("\"%s\""), *Path),
        true,
        true,
        true,
        &NewPid,
        0,
        *WorkstationDir,
        nullptr);

    Receipt += FString::Printf(
        TEXT("NewStarted=%s\nNewPID=%u\n"),
        NewProc.IsValid() ? TEXT("true") : TEXT("false"),
        NewPid);

    if (NewProc.IsValid())
    {
        FPlatformProcess::CloseProc(NewProc);
    }
#endif

    FFileHelper::SaveStringToFile(
        Receipt,
        *ReceiptPath,
        FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM);
}
