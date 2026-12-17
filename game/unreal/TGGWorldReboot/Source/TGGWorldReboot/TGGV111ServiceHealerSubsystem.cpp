#include "TGGV111ServiceHealerSubsystem.h"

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
    const TCHAR* ReelLabExe =
        TEXT("C:/Users/mjaco/Desktop/TGG Reel Lab.exe");
    const TCHAR* ReelLabDir =
        TEXT("C:/Users/mjaco/Desktop");

    const TCHAR* StudioExe =
        TEXT("C:/TGG/TGGStudioOS_v11_1.exe");
    const TCHAR* StudioDir =
        TEXT("C:/TGG");

    const TCHAR* ReceiptPath =
        TEXT("C:/Users/mjaco/.tgg_master_final/betalab/candidates/R11_UNREAL_SOURCE_REPAIR/Config/TGG_V111_SERVICE_HEALER.ini");
}

void UTGGV111ServiceHealerSubsystem::OnWorldBeginPlay(UWorld& InWorld)
{
    Super::OnWorldBeginPlay(InWorld);

    if (!InWorld.IsGameWorld())
    {
        return;
    }

    InWorld.GetTimerManager().SetTimer(
        HealTimer,
        this,
        &UTGGV111ServiceHealerSubsystem::TickHeal,
        5.0f,
        true,
        3.0f);
}

void UTGGV111ServiceHealerSubsystem::Deinitialize()
{
    if (UWorld* World = GetWorld())
    {
        World->GetTimerManager().ClearTimer(HealTimer);
    }

    Super::Deinitialize();
}

bool UTGGV111ServiceHealerSubsystem::IsPortOpen(int32 Port) const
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
        TEXT("TGGV111ServiceHealerProbe"),
        false);

    if (!Socket)
    {
        return false;
    }

    Socket->SetNonBlocking(false);
    const bool bConnected = Socket->Connect(*Address);

    Socket->Close();
    SocketSubsystem->DestroySocket(Socket);

    return bConnected;
}

// TGG World must never launch workstation applications from game runtime.
// Native Relay/Studio OS own service startup and health recovery.
bool UTGGV111ServiceHealerSubsystem::LaunchHidden(
    const FString& ExePath,
    const FString& WorkingDir,
    uint32& OutPid) const
{
    OutPid = 0;
    return false;
}

void UTGGV111ServiceHealerSubsystem::TickHeal()
{
    const bool b8877Open = IsPortOpen(8877);
    const bool b8878Open = IsPortOpen(8878);
    // Passive, read-only health monitoring; no CreateProc or shell subprocess.
    WriteReceipt(b8877Open, b8878Open);
    if (b8877Open && b8878Open)
    {
        if (UWorld* World = GetWorld())
        {
            World->GetTimerManager().ClearTimer(HealTimer);
        }
    }
}

void UTGGV111ServiceHealerSubsystem::WriteReceipt(
    bool b8877Open,
    bool b8878Open) const
{
    const bool bReelLabExePresent =
        IFileManager::Get().FileExists(ReelLabExe);
    const bool bStudioExePresent =
        IFileManager::Get().FileExists(StudioExe);

    const FString Receipt = FString::Printf(
        TEXT("[TGGV111ServiceHealer]\n")
        TEXT("Schema=TGG_V111_SERVICE_HEALER_V1\n")
        TEXT("ObservedAtUtc=%s\n")
        TEXT("ReelLabExePresent=%s\n")
        TEXT("StudioExePresent=%s\n")
        TEXT("Port8877Open=%s\n")
        TEXT("Port8878Open=%s\n")
        TEXT("ReelLabLaunchAttempted=%s\n")
        TEXT("ReelLabLaunchPid=%u\n")
        TEXT("StudioLaunchAttempted=%s\n")
        TEXT("StudioLaunchPid=%u\n")
        TEXT("ProcessTerminationPerformed=false\n")
        TEXT("ReelLabPreserved=true\n")
        TEXT("StudioDedicatedPort=8878\n"),
        *FDateTime::UtcNow().ToIso8601(),
        bReelLabExePresent ? TEXT("true") : TEXT("false"),
        bStudioExePresent ? TEXT("true") : TEXT("false"),
        b8877Open ? TEXT("true") : TEXT("false"),
        b8878Open ? TEXT("true") : TEXT("false"),
        bReelLabLaunchAttempted ? TEXT("true") : TEXT("false"),
        ReelLabPid,
        bStudioLaunchAttempted ? TEXT("true") : TEXT("false"),
        StudioPid);

    FFileHelper::SaveStringToFile(
        Receipt,
        ReceiptPath,
        FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM);
}
