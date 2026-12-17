#include "TGGAutoCoreRecoverySubsystem.h"

#include "Engine/World.h"
#include "HAL/FileManager.h"
#include "HAL/PlatformProcess.h"
#include "IPAddress.h"
#include "Misc/DateTime.h"
#include "Misc/FileHelper.h"
#include "SocketSubsystem.h"
#include "Sockets.h"
#include "TimerManager.h"

namespace
{
    const TCHAR* ComfyRestoreScript = TEXT("C:/TGG/RESTORE_COMFY.ps1");
    const TCHAR* ComfyMainPy = TEXT("C:/TGG/ComfyUI/main.py");
    const TCHAR* Python312 = TEXT("C:/Users/mjaco/AppData/Local/Programs/Python/Python312/python.exe");
    const TCHAR* DesignerLauncher = TEXT("C:/TGG/START_TGG_DESIGNER_STUDIO.cmd");

    const TCHAR* ReceiptPath =
        TEXT("C:/Users/mjaco/.tgg_master_final/betalab/candidates/R11_UNREAL_SOURCE_REPAIR/Config/TGG_AUTO_CORE_RECOVERY_RECEIPT.ini");
}

void UTGGAutoCoreRecoverySubsystem::OnWorldBeginPlay(UWorld& InWorld)
{
    Super::OnWorldBeginPlay(InWorld);

    if (!InWorld.IsGameWorld())
    {
        return;
    }

    InWorld.GetTimerManager().SetTimer(
        RecoveryTimer,
        this,
        &UTGGAutoCoreRecoverySubsystem::RunRecovery,
        5.0f,
        true,
        1.0f);
}

void UTGGAutoCoreRecoverySubsystem::Deinitialize()
{
    if (UWorld* World = GetWorld())
    {
        World->GetTimerManager().ClearTimer(RecoveryTimer);
    }

    Super::Deinitialize();
}

bool UTGGAutoCoreRecoverySubsystem::IsTcpPortOpen(int32 Port) const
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
        TEXT("TGGAutoCoreRecoveryProbe"),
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
            FTimespan::FromMilliseconds(50.0));

        bConnected =
            Socket->GetConnectionState() == SCS_Connected;
    }

    Socket->Close();
    SocketSubsystem->DestroySocket(Socket);
    return bConnected;
}

bool UTGGAutoCoreRecoverySubsystem::LaunchComfyRecovery()
{
    IFileManager& FM = IFileManager::Get();

    if (FM.FileExists(ComfyRestoreScript))
    {
        const FString Args = FString::Printf(
            TEXT("-NoLogo -NoProfile -NonInteractive -ExecutionPolicy Bypass -WindowStyle Hidden -File \"%s\""),
            ComfyRestoreScript);

        uint32 Pid = 0;
        FProcHandle Handle = FPlatformProcess::CreateProc(
            TEXT("C:/Windows/System32/WindowsPowerShell/v1.0/powershell.exe"),
            *Args,
            true,
            true,
            true,
            &Pid,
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

    if (FM.FileExists(ComfyMainPy) && FM.FileExists(Python312))
    {
        const FString Args = FString::Printf(
            TEXT("\"%s\" --listen 127.0.0.1 --port 8188"),
            ComfyMainPy);

        uint32 Pid = 0;
        FProcHandle Handle = FPlatformProcess::CreateProc(
            Python312,
            *Args,
            true,
            true,
            true,
            &Pid,
            0,
            TEXT("C:/TGG/ComfyUI"),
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

    return false;
}

bool UTGGAutoCoreRecoverySubsystem::LaunchDesignerGateway()
{
    if (!IFileManager::Get().FileExists(DesignerLauncher))
    {
        return false;
    }

    const FString Args = FString::Printf(
        TEXT("/d /c \"\"%s\"\""),
        DesignerLauncher);

    uint32 Pid = 0;
    FProcHandle Handle = FPlatformProcess::CreateProc(
        TEXT("C:/Windows/System32/cmd.exe"),
        *Args,
        true,
        true,
        true,
        &Pid,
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

void UTGGAutoCoreRecoverySubsystem::RunRecovery()
{
    const bool b8188Open = IsTcpPortOpen(8188);
    const bool b8810Open = IsTcpPortOpen(8810);

    if (!bRecoveryStarted)
    {
        bRecoveryStarted = true;

        if (!b8188Open)
        {
            bComfyLaunchAttempted = true;
            bComfyLaunchStarted = LaunchComfyRecovery();
        }

        if (!b8810Open)
        {
            bGatewayLaunchAttempted = true;
            bGatewayLaunchStarted = LaunchDesignerGateway();
        }

        WriteReceipt(TEXT("RECOVERY_ATTEMPTED"));
        return;
    }

    const bool b8188After = IsTcpPortOpen(8188);
    const bool b8810After = IsTcpPortOpen(8810);

    const bool bPass = b8188After && b8810After;

    WriteReceipt(
        bPass
            ? TEXT("PASS")
            : TEXT("PARTIAL_OR_BLOCKED"));

    if (bPass)
    {
        if (UWorld* World = GetWorld())
        {
            World->GetTimerManager().ClearTimer(RecoveryTimer);
        }
    }
}

void UTGGAutoCoreRecoverySubsystem::WriteReceipt(const FString& State) const
{
    IFileManager& FM = IFileManager::Get();

    const bool b8188Open = IsTcpPortOpen(8188);
    const bool b8810Open = IsTcpPortOpen(8810);

    const FString Receipt = FString::Printf(
        TEXT("[TGGAutoCoreRecovery]\n")
        TEXT("Schema=TGG_AUTO_CORE_RECOVERY_V1\n")
        TEXT("ObservedAtUtc=%s\n")
        TEXT("State=%s\n")
        TEXT("AutoFix=true\n")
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
        TEXT("ProcessTerminationPerformed=false\n"),
        *FDateTime::UtcNow().ToIso8601(),
        *State,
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
        ReceiptPath,
        FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM);
}
