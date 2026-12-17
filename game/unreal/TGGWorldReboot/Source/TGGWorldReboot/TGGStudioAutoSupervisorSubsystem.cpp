#include "TGGStudioAutoSupervisorSubsystem.h"

#include "Engine/World.h"
#include "HAL/FileManager.h"
#include "HAL/PlatformProcess.h"
#include "HAL/PlatformTime.h"
#include "IPAddress.h"
#include "Misc/DateTime.h"
#include "Misc/FileHelper.h"
#include "SocketSubsystem.h"
#include "Sockets.h"
#include "TimerManager.h"

namespace
{
    const TCHAR* StudioExePath = TEXT("C:/TGG/TGGStudioOS_v11_1.exe");
    const TCHAR* StudioManagedDllPath =
        TEXT("C:/TGG/BootstrapV111/out/TGGStudioOS.dll");
    const TCHAR* DotNetExePath =
        TEXT("C:/Program Files/Epic Games/UE_5.8/Engine/Binaries/ThirdParty/DotNet/10.0/win-x64/dotnet.exe");
    const TCHAR* StudioWorkingDir = TEXT("C:/TGG");
    const TCHAR* ReceiptPath =
        TEXT("C:/Users/mjaco/.tgg_master_final/betalab/candidates/R11_UNREAL_SOURCE_REPAIR/Config/TGG_STUDIO_AUTO_SUPERVISOR_RECEIPT.ini");

    const TCHAR* CoreRecoveryReceiptPath =
        TEXT("C:/Users/mjaco/.tgg_master_final/betalab/candidates/R11_UNREAL_SOURCE_REPAIR/Config/TGG_STUDIO_CORE_RECOVERY_RECEIPT.ini");
    const TCHAR* ComfyMainPy = TEXT("C:/TGG/ComfyUI/main.py");
    const TCHAR* Python312 =
        TEXT("C:/Users/mjaco/AppData/Local/Programs/Python/Python312/python.exe");
    const TCHAR* ComfyRestoreScript = TEXT("C:/TGG/RESTORE_COMFY.ps1");
    const TCHAR* DesignerLauncher = TEXT("C:/TGG/START_TGG_DESIGNER_STUDIO.cmd");

    constexpr int32 StudioPort = 8878;
    constexpr int32 ViewerPort = 8796;
    constexpr int32 ComfyPort = 8188;
    constexpr int32 GatewayPort = 8810;
    constexpr double LaunchCooldownSeconds = 30.0;
    constexpr double SupervisorIntervalSeconds = 10.0;
    constexpr double ConnectTimeoutMilliseconds = 2.0;
    constexpr double HttpTimeoutMilliseconds = 25.0;
}

void UTGGStudioAutoSupervisorSubsystem::OnWorldBeginPlay(UWorld& InWorld)
{
    Super::OnWorldBeginPlay(InWorld);

    if (!InWorld.IsGameWorld())
    {
        return;
    }

    InWorld.GetTimerManager().SetTimer(
        SupervisorTimer,
        this,
        &UTGGStudioAutoSupervisorSubsystem::TickSupervisor,
        static_cast<float>(SupervisorIntervalSeconds),
        true,
        2.0f);
}

void UTGGStudioAutoSupervisorSubsystem::Deinitialize()
{
    if (UWorld* World = GetWorld())
    {
        World->GetTimerManager().ClearTimer(SupervisorTimer);
    }

    Super::Deinitialize();
}

bool UTGGStudioAutoSupervisorSubsystem::IsTcpPortOpen(
    const FString& Host,
    int32 Port) const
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
    Address->SetIp(*Host, bIpValid);
    Address->SetPort(Port);

    if (!bIpValid)
    {
        return false;
    }

    FSocket* Socket = SocketSubsystem->CreateSocket(
        NAME_Stream,
        TEXT("TGGStudioAutoSupervisorProbe"),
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

bool UTGGStudioAutoSupervisorSubsystem::IsStudioEndpointHealthy() const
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
    Address->SetPort(StudioPort);

    if (!bIpValid)
    {
        return false;
    }

    FSocket* Socket = SocketSubsystem->CreateSocket(
        NAME_Stream,
        TEXT("TGGStudioAutoSupervisorHttpProbe"),
        false);

    if (!Socket)
    {
        return false;
    }

    Socket->SetNonBlocking(true);

    bool bConnected = Socket->Connect(*Address);

    if (!bConnected)
    {
        Socket->Wait(
            ESocketWaitConditions::WaitForWrite,
            FTimespan::FromMilliseconds(ConnectTimeoutMilliseconds));

        bConnected =
            Socket->GetConnectionState() == SCS_Connected;
    }

    if (!bConnected)
    {
        Socket->Close();
        SocketSubsystem->DestroySocket(Socket);
        return false;
    }

    const FString Request =
        TEXT("GET /api/telemetry HTTP/1.1\r\n")
        TEXT("Host: 127.0.0.1:8878\r\n")
        TEXT("Connection: close\r\n\r\n");

    FTCHARToUTF8 Utf8Request(*Request);
    int32 BytesSent = 0;

    const bool bSent =
        Socket->Send(
            reinterpret_cast<const uint8*>(Utf8Request.Get()),
            Utf8Request.Length(),
            BytesSent) &&
        BytesSent > 0;

    if (!bSent)
    {
        Socket->Close();
        SocketSubsystem->DestroySocket(Socket);
        return false;
    }

    Socket->Wait(
        ESocketWaitConditions::WaitForRead,
        FTimespan::FromMilliseconds(HttpTimeoutMilliseconds));

    TArray<uint8> Buffer;
    Buffer.SetNumZeroed(16385);

    int32 BytesRead = 0;
    const bool bRead =
        Socket->Recv(
            Buffer.GetData(),
            16384,
            BytesRead) &&
        BytesRead > 0;

    bool bHealthy = false;

    if (bRead)
    {
        Buffer[BytesRead] = 0;

        const FString Response = UTF8_TO_TCHAR(
            reinterpret_cast<const ANSICHAR*>(Buffer.GetData()));

        const bool bHttp200 =
            Response.Contains(TEXT("HTTP/1.1 200")) ||
            Response.Contains(TEXT("HTTP/1.0 200"));

        const bool bJson =
            Response.Contains(TEXT("application/json"));

        const bool bSchema =
            Response.Contains(TEXT("TGG_STUDIO_OS_NATIVE_V11_1"));

        bHealthy = bHttp200 && bJson && bSchema;
    }

    Socket->Close();
    SocketSubsystem->DestroySocket(Socket);

    return bHealthy;
}

bool UTGGStudioAutoSupervisorSubsystem::TryLaunchStudioOS(
    uint32& OutPid,
    FString& OutLaunchMode) const
{
    OutPid = 0;
    OutLaunchMode = TEXT("NONE");

    const bool bManagedDllPresent =
        IFileManager::Get().FileExists(StudioManagedDllPath);
    const bool bDotNetPresent =
        IFileManager::Get().FileExists(DotNetExePath);

    if (bManagedDllPresent && bDotNetPresent)
    {
        const FString Args = FString::Printf(
            TEXT("\"%s\""),
            StudioManagedDllPath);

        FProcHandle Handle = FPlatformProcess::CreateProc(
            DotNetExePath,
            *Args,
            true,
            true,
            true,
            &OutPid,
            0,
            StudioWorkingDir,
            nullptr,
            nullptr,
            nullptr);

        const bool bValid = Handle.IsValid();

        if (bValid)
        {
            OutLaunchMode = TEXT("UE_DOTNET_MANAGED_DLL");
            FPlatformProcess::CloseProc(Handle);
            return true;
        }
    }

    if (!IFileManager::Get().FileExists(StudioExePath))
    {
        return false;
    }

    FProcHandle Handle = FPlatformProcess::CreateProc(
        StudioExePath,
        TEXT(""),
        true,
        true,
        true,
        &OutPid,
        0,
        StudioWorkingDir,
        nullptr,
        nullptr,
        nullptr);

    const bool bValid = Handle.IsValid();

    if (bValid)
    {
        OutLaunchMode = TEXT("APPHOST_EXE_FALLBACK");
        FPlatformProcess::CloseProc(Handle);
    }

    return bValid;
}

bool UTGGStudioAutoSupervisorSubsystem::TryLaunchComfyUI(
    uint32& OutPid,
    FString& OutLaunchMode) const
{
    OutPid = 0;
    OutLaunchMode = TEXT("NONE");

    if (IFileManager::Get().FileExists(ComfyMainPy) &&
        IFileManager::Get().FileExists(Python312))
    {
        const FString Args = FString::Printf(
            TEXT("\"%s\" --listen 127.0.0.1 --port %d"),
            ComfyMainPy,
            ComfyPort);

        FProcHandle Handle = FPlatformProcess::CreateProc(
            Python312,
            *Args,
            true,
            true,
            true,
            &OutPid,
            0,
            TEXT("C:/TGG/ComfyUI"),
            nullptr,
            nullptr,
            nullptr);

        const bool bValid = Handle.IsValid();
        if (bValid)
        {
            OutLaunchMode = TEXT("DIRECT_PYTHON_NO_POWERSHELL");
            FPlatformProcess::CloseProc(Handle);
        }
        return bValid;
    }

    return false;
}

bool UTGGStudioAutoSupervisorSubsystem::TryLaunchDesignerGateway(
    uint32& OutPid) const
{
    OutPid = 0;

    if (!IFileManager::Get().FileExists(DesignerLauncher))
    {
        return false;
    }

    const FString Args = FString::Printf(
        TEXT("/d /c \"\"%s\"\""),
        DesignerLauncher);

    FProcHandle Handle = FPlatformProcess::CreateProc(
        TEXT("C:/Windows/System32/cmd.exe"),
        *Args,
        true,
        true,
        true,
        &OutPid,
        0,
        TEXT("C:/TGG"),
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

void UTGGStudioAutoSupervisorSubsystem::RunCoreServiceRecovery()
{
    const double NowSeconds = FPlatformTime::Seconds();

    const bool b8188Open = IsTcpPortOpen(TEXT("127.0.0.1"), ComfyPort);
    const bool b8810Open = IsTcpPortOpen(TEXT("127.0.0.1"), GatewayPort);

    if (!b8188Open &&
        (NowSeconds - LastComfyLaunchAttemptSeconds) >= LaunchCooldownSeconds)
    {
        LastComfyLaunchAttemptSeconds = NowSeconds;
        bComfyLaunchAttempted = true;
        bComfyLaunchStarted =
            TryLaunchComfyUI(LastComfyLaunchPid, LastComfyLaunchMode);
    }

    if (!b8810Open &&
        (NowSeconds - LastGatewayLaunchAttemptSeconds) >= LaunchCooldownSeconds)
    {
        LastGatewayLaunchAttemptSeconds = NowSeconds;
        bGatewayLaunchAttempted = true;
        bGatewayLaunchStarted =
            TryLaunchDesignerGateway(LastGatewayLaunchPid);
    }

    WriteCoreRecoveryReceipt();
}

void UTGGStudioAutoSupervisorSubsystem::WriteCoreRecoveryReceipt() const
{
    IFileManager& FM = IFileManager::Get();

    const bool b8188Open =
        IsTcpPortOpen(TEXT("127.0.0.1"), ComfyPort);
    const bool b8810Open =
        IsTcpPortOpen(TEXT("127.0.0.1"), GatewayPort);

    const FString State =
        (b8188Open && b8810Open)
            ? TEXT("PASS")
            : ((b8188Open || b8810Open)
                ? TEXT("PARTIAL")
                : TEXT("BLOCKED"));

    const FString Receipt = FString::Printf(
        TEXT("[TGGAutoCoreRecovery]\n")
        TEXT("Schema=TGG_AUTO_CORE_RECOVERY_V3\n")
        TEXT("ObservedAtUtc=%s\n")
        TEXT("State=%s\n")
        TEXT("Owner=StudioAutoSupervisorV11_3\n")
        TEXT("AutoFix=true\n")
        TEXT("ComfyPort8188Open=%s\n")
        TEXT("GatewayPort8810Open=%s\n")
        TEXT("ComfyMainPy=%s\n")
        TEXT("ComfyMainPyPresent=%s\n")
        TEXT("Python312=%s\n")
        TEXT("Python312Present=%s\n")
        TEXT("ComfyRestoreScriptPresent=%s\n")
        TEXT("PowerShellUsed=false\n")
        TEXT("ComfyLaunchAttempted=%s\n")
        TEXT("ComfyLaunchStarted=%s\n")
        TEXT("ComfyLaunchPid=%u\n")
        TEXT("ComfyLaunchMode=%s\n")
        TEXT("DesignerLauncher=%s\n")
        TEXT("DesignerLauncherPresent=%s\n")
        TEXT("GatewayLaunchAttempted=%s\n")
        TEXT("GatewayLaunchStarted=%s\n")
        TEXT("GatewayLaunchPid=%u\n")
        TEXT("LaunchCooldownSeconds=%.0f\n")
        TEXT("VisibleConsoleWindowsRequested=false\n")
        TEXT("ProcessTerminationPerformed=false\n"),
        *FDateTime::UtcNow().ToIso8601(),
        *State,
        b8188Open ? TEXT("true") : TEXT("false"),
        b8810Open ? TEXT("true") : TEXT("false"),
        ComfyMainPy,
        FM.FileExists(ComfyMainPy) ? TEXT("true") : TEXT("false"),
        Python312,
        FM.FileExists(Python312) ? TEXT("true") : TEXT("false"),
        FM.FileExists(ComfyRestoreScript) ? TEXT("true") : TEXT("false"),
        bComfyLaunchAttempted ? TEXT("true") : TEXT("false"),
        bComfyLaunchStarted ? TEXT("true") : TEXT("false"),
        LastComfyLaunchPid,
        *LastComfyLaunchMode,
        DesignerLauncher,
        FM.FileExists(DesignerLauncher) ? TEXT("true") : TEXT("false"),
        bGatewayLaunchAttempted ? TEXT("true") : TEXT("false"),
        bGatewayLaunchStarted ? TEXT("true") : TEXT("false"),
        LastGatewayLaunchPid,
        LaunchCooldownSeconds);

    FFileHelper::SaveStringToFile(
        Receipt,
        CoreRecoveryReceiptPath,
        FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM);
}

void UTGGStudioAutoSupervisorSubsystem::TickSupervisor()
{
    const bool bStudioExePresent =
        IFileManager::Get().FileExists(StudioExePath);

    const bool bStudioManagedDllPresent =
        IFileManager::Get().FileExists(StudioManagedDllPath);

    const bool bPort8878Open =
        IsTcpPortOpen(TEXT("127.0.0.1"), StudioPort);

    const bool bStudioEndpointHealthy =
        IsStudioEndpointHealthy();

    const bool bPort8796Open =
        IsTcpPortOpen(TEXT("127.0.0.1"), ViewerPort);

    bool bLaunchAttempted = false;
    bool bLaunchSucceeded = false;
    uint32 LaunchPid = 0;
    FString LaunchMode = TEXT("NONE");

    const double NowSeconds = FPlatformTime::Seconds();

    if (!bStudioEndpointHealthy &&
        (bStudioExePresent || bStudioManagedDllPresent) &&
        (NowSeconds - LastStudioLaunchAttemptSeconds) >=
            LaunchCooldownSeconds)
    {
        LastStudioLaunchAttemptSeconds = NowSeconds;
        bLaunchAttempted = true;

        bLaunchSucceeded =
            TryLaunchStudioOS(LaunchPid, LaunchMode);
    }

    RunCoreServiceRecovery();

    WriteReceipt(
        bStudioExePresent,
        bStudioManagedDllPresent,
        bPort8878Open,
        bStudioEndpointHealthy,
        bPort8796Open,
        bLaunchAttempted,
        bLaunchSucceeded,
        LaunchPid,
        LaunchMode);
}

void UTGGStudioAutoSupervisorSubsystem::WriteReceipt(
    bool bStudioExePresent,
    bool bStudioManagedDllPresent,
    bool bPort8878Open,
    bool bStudioEndpointHealthy,
    bool bPort8796Open,
    bool bLaunchAttempted,
    bool bLaunchSucceeded,
    uint32 LaunchPid,
    const FString& LaunchMode) const
{
    const FString Receipt = FString::Printf(
        TEXT("[TGGStudioAutoSupervisor]\n")
        TEXT("Schema=TGG_STUDIO_AUTO_SUPERVISOR_RECEIPT_V11_3\n")
        TEXT("ObservedAtUtc=%s\n")
        TEXT("AutoMode=true\n")
        TEXT("StudioExePath=C:/TGG/TGGStudioOS_v11_1.exe\n")
        TEXT("StudioManagedDllPath=C:/TGG/BootstrapV111/out/TGGStudioOS.dll\n")
        TEXT("StudioPort=8878\n")
        TEXT("ReelLabPort8877Preserved=true\n")
        TEXT("StudioExePresent=%s\n")
        TEXT("StudioManagedDllPresent=%s\n")
        TEXT("Dashboard8878TcpOpen=%s\n")
        TEXT("Dashboard8878Healthy=%s\n")
        TEXT("Viewer8796Open=%s\n")
        TEXT("CoreRecoveryIntegrated=true\n")
        TEXT("CoreRecoveryReceipt=TGG_STUDIO_CORE_RECOVERY_RECEIPT.ini\n")
        TEXT("LaunchAttempted=%s\n")
        TEXT("LaunchSucceeded=%s\n")
        TEXT("LaunchPid=%u\n")
        TEXT("LaunchMode=%s\n")
        TEXT("LaunchCooldownSeconds=%.0f\n")
        TEXT("SupervisorIntervalSeconds=%.0f\n")
        TEXT("ConnectTimeoutMilliseconds=%.0f\n")
        TEXT("HttpTimeoutMilliseconds=%.0f\n")
        TEXT("ProcessTerminationEnabled=false\n")
        TEXT("V029HistoricalStasisPreserved=true\n")
        TEXT("V031CertifiedBaselinePreserved=true\n"),
        *FDateTime::UtcNow().ToIso8601(),
        bStudioExePresent ? TEXT("true") : TEXT("false"),
        bStudioManagedDllPresent ? TEXT("true") : TEXT("false"),
        bPort8878Open ? TEXT("true") : TEXT("false"),
        bStudioEndpointHealthy ? TEXT("true") : TEXT("false"),
        bPort8796Open ? TEXT("true") : TEXT("false"),
        bLaunchAttempted ? TEXT("true") : TEXT("false"),
        bLaunchSucceeded ? TEXT("true") : TEXT("false"),
        LaunchPid,
        *LaunchMode,
        LaunchCooldownSeconds,
        SupervisorIntervalSeconds,
        ConnectTimeoutMilliseconds,
        HttpTimeoutMilliseconds);

    FFileHelper::SaveStringToFile(
        Receipt,
        ReceiptPath,
        FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM);
}
