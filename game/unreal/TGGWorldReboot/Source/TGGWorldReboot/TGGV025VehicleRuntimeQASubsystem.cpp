#include "TGGV025VehicleRuntimeQASubsystem.h"

#include "Engine/StaticMesh.h"
#include "Engine/World.h"
#include "HAL/FileManager.h"
#include "HAL/PlatformMemory.h"
#include "HAL/PlatformProcess.h"
#include "HAL/PlatformMisc.h"
#include "IPAddress.h"
#include "Misc/DateTime.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "SocketSubsystem.h"
#include "Sockets.h"
#include "UObject/UObjectGlobals.h"

#if PLATFORM_WINDOWS
#include "Windows/AllowWindowsPlatformTypes.h"
#include <Windows.h>
#include <TlHelp32.h>
#include "Windows/HideWindowsPlatformTypes.h"
#endif

namespace
{
    // One named mutex per interactive Windows session. Never closes other
    // instances, and never interferes with multi-instance Play In Editor.
    #if PLATFORM_WINDOWS && !WITH_EDITOR
    static HANDLE GRetailInstanceMutex = nullptr;

    bool IsPrimaryTGGWorldProcess()
    {
        if (GRetailInstanceMutex)
        {
            return true;
        }

        HANDLE Candidate = CreateMutexW(
            nullptr, false, L"Local\\TGGWorldReboot_Game_SingleInstance_v1");
        if (!Candidate)
        {
            UE_LOG(LogTemp, Error,
                TEXT("TGG_SINGLE_INSTANCE: named mutex unavailable, Win32 error=%u"),
                static_cast<uint32>(GetLastError()));
            return false;
        }

        const DWORD LastError = GetLastError();
        if (LastError == ERROR_ALREADY_EXISTS)
        {
            CloseHandle(Candidate);
            UE_LOG(LogTemp, Warning,
                TEXT("TGG_SINGLE_INSTANCE: another current retail game instance owns the mutex; exiting only this new process"));
            return false;
        }

        GRetailInstanceMutex = Candidate;
        UE_LOG(LogTemp, Display,
            TEXT("TGG_SINGLE_INSTANCE: current process acquired single-owner mutex"));
        return true;
    }
    #else
    bool IsPrimaryTGGWorldProcess() { return true; }
    #endif

    static const TCHAR* CoupePath =
        TEXT("/Game/TGG/Vehicles/Level01/SM_TGG_Player_TGG01_Coupe.SM_TGG_Player_TGG01_Coupe");

    static const TCHAR* CoupeAssetFile =
        TEXT("C:/Users/mjaco/.tgg_master_final/betalab/candidates/R11_UNREAL_SOURCE_REPAIR/Content/TGG/Vehicles/Level01/SM_TGG_Player_TGG01_Coupe.uasset");

    static const TCHAR* ReceiptPath =
        TEXT("C:/Users/mjaco/.tgg_master_final/betalab/candidates/R11_UNREAL_SOURCE_REPAIR/Config/TGG_V025_VEHICLE_RUNTIME_QA.ini");

    static const TCHAR* CoreRecoveryReceiptPath =
        TEXT("C:/Users/mjaco/.tgg_master_final/betalab/candidates/R11_UNREAL_SOURCE_REPAIR/Config/TGG_V025_CORE_RECOVERY_RECEIPT.ini");

    static const TCHAR* ComfyRestoreScript =
        TEXT("C:/TGG/RESTORE_COMFY.ps1");

    static const TCHAR* ComfyMainPy =
        TEXT("C:/TGG/ComfyUI/main.py");

    static const TCHAR* Python312 =
        TEXT("C:/Users/mjaco/AppData/Local/Programs/Python/Python312/python.exe");

    static const TCHAR* DesignerLauncher =
        TEXT("C:/TGG/START_TGG_DESIGNER_STUDIO.cmd");

    static bool bCoreRecoveryAttempted = false;
    static bool bComfyLaunchAttempted = false;
    static bool bComfyLaunchStarted = false;
    static bool bGatewayLaunchAttempted = false;
    static bool bGatewayLaunchStarted = false;

    bool IsLocalTcpPortOpen(const int32 Port)
    {
        ISocketSubsystem* SocketSubsystem =
            ISocketSubsystem::Get(PLATFORM_SOCKETSUBSYSTEM);

        if (!SocketSubsystem)
        {
            return false;
        }

        TSharedRef<FInternetAddr> Address =
            SocketSubsystem->CreateInternetAddr();

        bool bIpValid = false;
        Address->SetIp(TEXT("127.0.0.1"), bIpValid);
        Address->SetPort(Port);

        if (!bIpValid)
        {
            return false;
        }

        FSocket* Socket = SocketSubsystem->CreateSocket(
            NAME_Stream,
            TEXT("TGGV025CoreRecoveryProbe"),
            false);

        if (!Socket)
        {
            return false;
        }

        Socket->SetNonBlocking(true);

        bool bConnected = Socket->Connect(*Address);
        if (!bConnected && Socket->GetConnectionState() != SCS_Connected)
        {
            Socket->Wait(
                ESocketWaitConditions::WaitForWrite,
                FTimespan::FromMilliseconds(2.0));
            bConnected = Socket->GetConnectionState() == SCS_Connected;
        }
        else
        {
            bConnected = true;
        }

        Socket->Close();
        SocketSubsystem->DestroySocket(Socket);
        return bConnected;
    }

    bool LaunchHiddenProcess(
        const TCHAR* Executable,
        const FString& Args,
        const TCHAR* WorkingDirectory)
    {
        uint32 Pid = 0;

        FProcHandle Handle = FPlatformProcess::CreateProc(
            Executable,
            *Args,
            true,
            true,
            true,
            &Pid,
            0,
            WorkingDirectory,
            nullptr,
            nullptr,
            nullptr);

        const bool bValid = Handle.IsValid();

        if (bValid)
        {
            FPlatformProcess::CloseProc(Handle);
        }

        return bValid;
    }

    TArray<FString> GetRecoveryRoots()
    {
        return {
            TEXT("C:/TGG"),
            TEXT("C:/Users/mjaco/AppData/Local/TGG"),
            TEXT("C:/Users/mjaco/.tgg_master_final"),
            TEXT("C:/Users/mjaco/Desktop"),
            TEXT("C:/Users/mjaco/Downloads")
        };
    }

    FString FindRecoveryFile(
        const FString& FileName,
        const FString& RequiredFragment = FString())
    {
        IFileManager& FM = IFileManager::Get();

        for (const FString& Root : GetRecoveryRoots())
        {
            if (!FM.DirectoryExists(*Root))
            {
                continue;
            }

            TArray<FString> Found;
            FM.FindFilesRecursive(
                Found,
                *Root,
                *FileName,
                true,
                false,
                false);

            for (const FString& Candidate : Found)
            {
                if (RequiredFragment.IsEmpty() ||
                    Candidate.Contains(
                        RequiredFragment,
                        ESearchCase::IgnoreCase))
                {
                    return Candidate;
                }
            }
        }

        return FString();
    }

    void WriteDiscoveryReceipt(
        const FString& ComfyScript,
        const FString& ComfyMain,
        const FString& PythonExe,
        const FString& DesignerCmd,
        const FString& GatewayJs,
        const FString& NodeExe)
    {
        const FString Receipt = FString::Printf(
            TEXT("[TGGAutoCoreDiscovery]\\n")
            TEXT("Schema=TGG_AUTO_CORE_DISCOVERY_V1\\n")
            TEXT("ObservedAtUtc=%s\\n")
            TEXT("ComfyRestoreScript=%s\\n")
            TEXT("ComfyMainPy=%s\\n")
            TEXT("ComfyPython=%s\\n")
            TEXT("DesignerLauncher=%s\\n")
            TEXT("GatewayJs=%s\\n")
            TEXT("NodeExe=%s\\n"),
            *FDateTime::UtcNow().ToIso8601(),
            *ComfyScript,
            *ComfyMain,
            *PythonExe,
            *DesignerCmd,
            *GatewayJs,
            *NodeExe);

        FFileHelper::SaveStringToFile(
            Receipt,
            TEXT("C:/Users/mjaco/.tgg_master_final/betalab/candidates/R11_UNREAL_SOURCE_REPAIR/Config/TGG_AUTO_CORE_DISCOVERY.ini"),
            FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM);
    }

    bool TryLaunchComfy()
    {
        IFileManager& FM = IFileManager::Get();

        FString Script;
        if (FM.FileExists(ComfyRestoreScript))
        {
            Script = ComfyRestoreScript;
        }
        else
        {
            Script = FindRecoveryFile(TEXT("RESTORE_COMFY.ps1"));
        }

        FString MainPy;
        if (FM.FileExists(ComfyMainPy))
        {
            MainPy = ComfyMainPy;
        }
        else
        {
            MainPy = FindRecoveryFile(
                TEXT("main.py"),
                TEXT("ComfyUI"));
        }

        FString PythonExe;
        if (!MainPy.IsEmpty())
        {
            const FString ComfyDir = FPaths::GetPath(MainPy);
            const FString Parent = FPaths::GetPath(ComfyDir);

            const TArray<FString> PythonCandidates = {
                FPaths::Combine(Parent, TEXT("python_embeded/python.exe")),
                FPaths::Combine(Parent, TEXT("python_embedded/python.exe")),
                FPaths::Combine(ComfyDir, TEXT("python.exe")),
                FString(Python312)
            };

            for (const FString& Candidate : PythonCandidates)
            {
                if (FM.FileExists(*Candidate))
                {
                    PythonExe = Candidate;
                    break;
                }
            }
        }

        FString DesignerCmd =
            FM.FileExists(DesignerLauncher)
                ? FString(DesignerLauncher)
                : FindRecoveryFile(TEXT("START_TGG_DESIGNER_STUDIO.cmd"));

        FString GatewayJs =
            FindRecoveryFile(TEXT("tgg_ai_gateway.js"));

        FString NodeExe;
        for (const FString& Candidate : {
                 FString(TEXT("C:/Program Files/nodejs/node.exe")),
                 FString(TEXT("C:/Program Files (x86)/nodejs/node.exe"))
             })
        {
            if (FM.FileExists(*Candidate))
            {
                NodeExe = Candidate;
                break;
            }
        }

        WriteDiscoveryReceipt(
            Script,
            MainPy,
            PythonExe,
            DesignerCmd,
            GatewayJs,
            NodeExe);

        if (!Script.IsEmpty() && MainPy.IsEmpty())
        {
            const FString Args = FString::Printf(
                TEXT("-NoLogo -NoProfile -NonInteractive -ExecutionPolicy Bypass -WindowStyle Hidden -File \"%s\""),
                *Script);

            return LaunchHiddenProcess(
                TEXT("C:/Windows/System32/WindowsPowerShell/v1.0/powershell.exe"),
                Args,
                *FPaths::GetPath(Script));
        }

        if (!MainPy.IsEmpty() && !PythonExe.IsEmpty())
        {
            const FString Args = FString::Printf(
                TEXT("\"%s\" --listen 127.0.0.1 --port 8188"),
                *MainPy);

            const FString WorkingDir = FPaths::GetPath(MainPy);

            return LaunchHiddenProcess(
                *PythonExe,
                Args,
                *WorkingDir);
        }

        return false;
    }

    bool TryLaunchDesignerGateway()
    {
        IFileManager& FM = IFileManager::Get();

        FString DesignerCmd =
            FM.FileExists(DesignerLauncher)
                ? FString(DesignerLauncher)
                : FindRecoveryFile(TEXT("START_TGG_DESIGNER_STUDIO.cmd"));

        const FString GatewayJs =
            FindRecoveryFile(TEXT("tgg_ai_gateway.js"));

        FString NodeExe;
        for (const FString& Candidate : {
                 FString(TEXT("C:/Program Files/nodejs/node.exe")),
                 FString(TEXT("C:/Program Files (x86)/nodejs/node.exe"))
             })
        {
            if (FM.FileExists(*Candidate))
            {
                NodeExe = Candidate;
                break;
            }
        }

        const FString ComfyScript =
            FM.FileExists(ComfyRestoreScript)
                ? FString(ComfyRestoreScript)
                : FindRecoveryFile(TEXT("RESTORE_COMFY.ps1"));

        const FString ComfyMain =
            FM.FileExists(ComfyMainPy)
                ? FString(ComfyMainPy)
                : FindRecoveryFile(TEXT("main.py"), TEXT("ComfyUI"));

        WriteDiscoveryReceipt(
            ComfyScript,
            ComfyMain,
            FM.FileExists(Python312) ? FString(Python312) : FString(),
            DesignerCmd,
            GatewayJs,
            NodeExe);

        if (!DesignerCmd.IsEmpty())
        {
            const FString Args = FString::Printf(
                TEXT("/d /c \"\"%s\"\""),
                *DesignerCmd);

            return LaunchHiddenProcess(
                TEXT("C:/Windows/System32/cmd.exe"),
                Args,
                *FPaths::GetPath(DesignerCmd));
        }

        if (!GatewayJs.IsEmpty() && !NodeExe.IsEmpty())
        {
            const FString Args = FString::Printf(
                TEXT("\"%s\""),
                *GatewayJs);

            const FString WorkingDir = FPaths::GetPath(GatewayJs);

            return LaunchHiddenProcess(
                *NodeExe,
                Args,
                *WorkingDir);
        }

        return false;
    }

    void WriteCoreRecoveryReceipt(const TCHAR* State)
    {
        IFileManager& FM = IFileManager::Get();

        const bool b8188Open = IsLocalTcpPortOpen(8188);
        const bool b8810Open = IsLocalTcpPortOpen(8810);

        const FString Receipt = FString::Printf(
            TEXT("[TGGAutoCoreRecovery]\n")
            TEXT("Schema=TGG_AUTO_CORE_RECOVERY_V2\n")
            TEXT("ObservedAtUtc=%s\n")
            TEXT("State=%s\n")
            TEXT("AutoFix=false\n")
            TEXT("ExecutionOwner=EXTERNAL_TGG_NATIVE_RELAY\n")
            TEXT("ComfyPort8188Open=%s\n")
            TEXT("GatewayPort8810Open=%s\n")
            TEXT("ComfyRestoreScript=%s\n")
            TEXT("ComfyRestoreScriptPresent=%s\n")
            TEXT("ComfyMainPy=%s\n")
            TEXT("ComfyMainPyPresent=%s\n")
            TEXT("Python312Present=%s\n")
            TEXT("ComfyLaunchAttempted=%s\n")
            TEXT("ComfyLaunchStarted=%s\n")
            TEXT("DesignerLauncher=%s\n")
            TEXT("DesignerLauncherPresent=%s\n")
            TEXT("GatewayLaunchAttempted=%s\n")
            TEXT("GatewayLaunchStarted=%s\n")
            TEXT("VisibleConsoleWindowsRequested=false\n")
            TEXT("ProcessTerminationPerformedForServices=false\n"),
            *FDateTime::UtcNow().ToIso8601(),
            State,
            b8188Open ? TEXT("true") : TEXT("false"),
            b8810Open ? TEXT("true") : TEXT("false"),
            ComfyRestoreScript,
            FM.FileExists(ComfyRestoreScript) ? TEXT("true") : TEXT("false"),
            ComfyMainPy,
            FM.FileExists(ComfyMainPy) ? TEXT("true") : TEXT("false"),
            FM.FileExists(Python312) ? TEXT("true") : TEXT("false"),
            bComfyLaunchAttempted ? TEXT("true") : TEXT("false"),
            bComfyLaunchStarted ? TEXT("true") : TEXT("false"),
            DesignerLauncher,
            FM.FileExists(DesignerLauncher) ? TEXT("true") : TEXT("false"),
            bGatewayLaunchAttempted ? TEXT("true") : TEXT("false"),
            bGatewayLaunchStarted ? TEXT("true") : TEXT("false"));

        FFileHelper::SaveStringToFile(
            Receipt,
            CoreRecoveryReceiptPath,
            FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM);
    }

    void AttemptCoreRecoveryOnce()
    {
        if (bCoreRecoveryAttempted)
        {
            return;
        }

        bCoreRecoveryAttempted = true;

        if (!IsLocalTcpPortOpen(8188))
        {
            bComfyLaunchAttempted = true;
            bComfyLaunchStarted = TryLaunchComfy();
        }

        if (!IsLocalTcpPortOpen(8810))
        {
            bGatewayLaunchAttempted = true;
            bGatewayLaunchStarted = TryLaunchDesignerGateway();
        }

        WriteCoreRecoveryReceipt(TEXT("RECOVERY_ATTEMPTED"));
    }
}

void UTGGV025VehicleRuntimeQASubsystem::OnWorldBeginPlay(UWorld& InWorld)
{
    Super::OnWorldBeginPlay(InWorld);

    if (!InWorld.IsGameWorld())
    {
        return;
    }

    // Retail single-owner guard: refuse the duplicate instead of ever
    // terminating another TGG process or touching another player's saves.
    if (!IsPrimaryTGGWorldProcess())
    {
        FPlatformMisc::RequestExit(false);
        return;
    }

    // Retail startup stays passive: process lifecycle and cleanup are handled
    // only by the explicitly authorized external workstation supervisor.

    UStaticMesh* Coupe = LoadObject<UStaticMesh>(nullptr, CoupePath);
    bCoupeLoaded = Coupe != nullptr;
    CoupeObjectPath = bCoupeLoaded ? FString(CoupePath) : FString();

    if (Coupe)
    {
        CoupeMaterialSlots = Coupe->GetStaticMaterials().Num();
    }

    CoupeAssetSHA256 = ComputeSHA256(CoupeAssetFile);

    // Retail isolation: player startup never launches workstation services or
    // terminates any other TGG World process. The separately authorized Native
    // Relay owns service recovery and process lifecycle management.
    // Passive vehicle, resource, and network health monitoring remains active.

    InWorld.GetTimerManager().SetTimer(
        SampleTimer,
        this,
        &UTGGV025VehicleRuntimeQASubsystem::CaptureSample,
        15.0f,
        true,
        10.0f);
}

void UTGGV025VehicleRuntimeQASubsystem::CaptureSample()
{
    const FPlatformMemoryStats Stats = FPlatformMemory::GetStats();
    const double FreeGB =
        static_cast<double>(Stats.AvailablePhysical) /
        (1024.0 * 1024.0 * 1024.0);

    RamSamplesGB.Add(FreeGB);

    if (FreeGB >= 5.0)
    {
        ++ConsecutiveHealthySamples;
    }
    else
    {
        ConsecutiveHealthySamples = 0;
    }

    const bool bResourcePass = ConsecutiveHealthySamples >= 4;
    const bool bAssetPass =
        bCoupeLoaded &&
        CoupeMaterialSlots >= 8 &&
        !CoupeAssetSHA256.IsEmpty();
    const int32 ObservedProcessCount = CountTGGWorldProcesses();
    const bool bDuplicatePass = ObservedProcessCount >= 0 && ObservedProcessCount <= 1;

    const bool bCorePass =
        IsLocalTcpPortOpen(8188) &&
        IsLocalTcpPortOpen(8810);

    WriteCoreRecoveryReceipt(
        bCorePass
            ? TEXT("PASS")
            : TEXT("PARTIAL_OR_BLOCKED"));

    WriteReceipt(
        (bResourcePass && bAssetPass && bDuplicatePass)
            ? TEXT("PASS")
            : TEXT("COLLECTING"));

    if (bResourcePass && bAssetPass && bDuplicatePass)
    {
        if (UWorld* World = GetWorld())
        {
            World->GetTimerManager().ClearTimer(SampleTimer);
        }
    }
}

void UTGGV025VehicleRuntimeQASubsystem::WriteReceipt(const TCHAR* State)
{
    FString Samples;
    for (int32 Index = 0; Index < RamSamplesGB.Num(); ++Index)
    {
        Samples += FString::Printf(
            TEXT("RamSample_%02d_GB=%.3f\n"),
            Index + 1,
            RamSamplesGB[Index]);
    }

    FString Terminated;
    for (int32 Index = 0; Index < TerminatedDuplicatePIDs.Num(); ++Index)
    {
        Terminated += FString::Printf(
            TEXT("TerminatedDuplicatePID_%02d=%u\n"),
            Index + 1,
            TerminatedDuplicatePIDs[Index]);
    }

    // Passive process ownership audit. Enumerates names/PIDs/parent PIDs,
    // never opens a termination handle or changes another process.
    FString ObservedTGGProcesses;
    int32 ObservedProcessRows = 0;
#if PLATFORM_WINDOWS
    HANDLE ProcessSnapshot = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0);
    if (ProcessSnapshot != INVALID_HANDLE_VALUE)
    {
        PROCESSENTRY32W ProcessEntry;
        FMemory::Memzero(ProcessEntry);
        ProcessEntry.dwSize = sizeof(ProcessEntry);
        if (Process32FirstW(ProcessSnapshot, &ProcessEntry))
        {
            do
            {
                if (_wcsicmp(ProcessEntry.szExeFile, L"TGGWorld.exe") == 0 ||
                    _wcsicmp(ProcessEntry.szExeFile, L"TGGWorldReboot.exe") == 0)
                {
                    ObservedTGGProcesses += FString::Printf(
                        TEXT("Process_%02d=PID:%u,ParentPID:%u,Exe:%s\n"),
                        ++ObservedProcessRows,
                        static_cast<uint32>(ProcessEntry.th32ProcessID),
                        static_cast<uint32>(ProcessEntry.th32ParentProcessID),
                        ProcessEntry.szExeFile);
                }
            }
            while (Process32NextW(ProcessSnapshot, &ProcessEntry));
        }
        CloseHandle(ProcessSnapshot);
    }
#endif
    const int32 ProcessCount = CountTGGWorldProcesses();
    const bool bResourcePass = ConsecutiveHealthySamples >= 4;
    const bool bAssetPass =
        bCoupeLoaded &&
        CoupeMaterialSlots >= 8 &&
        !CoupeAssetSHA256.IsEmpty();
    const bool bDuplicatePass = ProcessCount >= 0 && ProcessCount <= 1;

    const FString Receipt = FString::Printf(
        TEXT("[TGGV025VehicleRuntimeQA]\n")
        TEXT("Schema=TGG_WORLD_V025_VEHICLE_RUNTIME_QA_V2\n")
        TEXT("State=%s\n")
        TEXT("RamFloorGB=5.0\n")
        TEXT("RequiredConsecutiveSamples=4\n")
        TEXT("SampleIntervalSeconds=15\n")
        TEXT("ConsecutiveHealthySamples=%d\n")
        TEXT("ResourceGatePass=%s\n")
        TEXT("CoupeLoaded=%s\n")
        TEXT("CoupeObjectPath=%s\n")
        TEXT("CoupeMaterialSlots=%d\n")
        TEXT("CoupeAssetSHA256=%s\n")
        TEXT("AssetGatePass=%s\n")
        TEXT("TGGWorldProcessCount=%d\n")
        TEXT("DuplicateRuntimePass=%s\n")
        TEXT("TerminatedDuplicateCount=%d\n")
        TEXT("CurrentVsNewPreview=PENDING\n")
        TEXT("LiveVisualQA=PENDING\n")
        TEXT("GameComplete=false\n")
        TEXT("\n[DuplicateCleanup]\n%s")
        TEXT("\n[Samples]\n%s"),
        State,
        ConsecutiveHealthySamples,
        bResourcePass ? TEXT("true") : TEXT("false"),
        bCoupeLoaded ? TEXT("true") : TEXT("false"),
        *CoupeObjectPath,
        CoupeMaterialSlots,
        *CoupeAssetSHA256,
        bAssetPass ? TEXT("true") : TEXT("false"),
        ProcessCount,
        bDuplicatePass ? TEXT("true") : TEXT("false"),
        TerminatedDuplicatePIDs.Num(),
        *Terminated,
        *Samples);

    const FString FullReceipt = Receipt + FString::Printf(
        TEXT("\n[ObservedTGGProcessOwners]\n")
        TEXT("EnumerationMode=READ_ONLY\n")
        TEXT("IncludesTGGWorldAndTGGWorldReboot=true\n")
        TEXT("ObservedProcessRows=%d\n")
        TEXT("ProcessesTerminatedByThisAudit=0\n"),
        ObservedProcessRows) + ObservedTGGProcesses;

    FFileHelper::SaveStringToFile(
        FullReceipt,
        ReceiptPath,
        FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM);
}

FString UTGGV025VehicleRuntimeQASubsystem::ComputeSHA256(const FString& FilePath) const
{
#if PLATFORM_WINDOWS
    int32 ReturnCode = -1;
    FString StdOut;
    FString StdErr;

    const FString Args = FString::Printf(
        TEXT("-hashfile \"%s\" SHA256"),
        *FilePath);

    FPlatformProcess::ExecProcess(
        TEXT("C:/Windows/System32/certutil.exe"),
        *Args,
        &ReturnCode,
        &StdOut,
        &StdErr);

    if (ReturnCode == 0)
    {
        TArray<FString> Lines;
        StdOut.ParseIntoArrayLines(Lines, true);

        for (FString Line : Lines)
        {
            Line = Line.TrimStartAndEnd();

            bool bHex = Line.Len() == 64;
            if (bHex)
            {
                for (const TCHAR C : Line)
                {
                    if (!FChar::IsHexDigit(C))
                    {
                        bHex = false;
                        break;
                    }
                }
            }

            if (bHex)
            {
                return Line.ToLower();
            }
        }
    }
#endif

    return FString();
}

int32 UTGGV025VehicleRuntimeQASubsystem::CountTGGWorldProcesses() const
{
#if PLATFORM_WINDOWS
    int32 Count = 0;

    HANDLE Snapshot = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0);
    if (Snapshot == INVALID_HANDLE_VALUE)
    {
        return -1;
    }

    PROCESSENTRY32W Entry;
    FMemory::Memzero(Entry);
    Entry.dwSize = sizeof(Entry);

    if (Process32FirstW(Snapshot, &Entry))
    {
        do
        {
            if (_wcsicmp(Entry.szExeFile, L"TGGWorld.exe") == 0 ||
                _wcsicmp(Entry.szExeFile, L"TGGWorldReboot.exe") == 0)
            {
                ++Count;
            }
        }
        while (Process32NextW(Snapshot, &Entry));
    }

    CloseHandle(Snapshot);
    return Count;
#else
    return -1;
#endif
}

void UTGGV025VehicleRuntimeQASubsystem::TerminateDuplicateTGGWorldProcesses()
{
    // Retail runtime never terminates another process. Process cleanup is external and separately authorized.
    UE_LOG(LogTemp, Display, TEXT("TGG_PROCESS_TERMINATION_DISABLED_IN_GAME"));
}
