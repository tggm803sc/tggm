#include "TGGV025ExternalSourceSnapshotSubsystem.h"

#include "Engine/World.h"
#include "HAL/FileManager.h"
#include "Misc/FileHelper.h"
#include "Misc/Base64.h"
#include "Misc/Paths.h"

void UTGGV025ExternalSourceSnapshotSubsystem::OnWorldBeginPlay(UWorld& InWorld)
{
    Super::OnWorldBeginPlay(InWorld);

    if (!InWorld.IsGameWorld())
    {
        return;
    }

    InWorld.GetTimerManager().SetTimer(
        SnapshotTimer,
        this,
        &UTGGV025ExternalSourceSnapshotSubsystem::CaptureSnapshot,
        1.5f,
        false);
}

void UTGGV025ExternalSourceSnapshotSubsystem::CaptureSnapshot()
{
    const FString User = TEXT("C:/Users/mjaco");
    const FString Root =
        User + TEXT("/.tgg_master_final/betalab/candidates/R11_UNREAL_SOURCE_REPAIR/Config/TGG_V025_EXTERNAL_SNAPSHOT");

    IFileManager::Get().MakeDirectory(*Root, true);

    struct FItem
    {
        const TCHAR* Name;
        FString Source;
    };

    TArray<FItem> Items = {
        {TEXT("tgg_workstation.py"), User + TEXT("/.tgg_master_final/workstation/tgg_workstation.py")},
        {TEXT("START_TGG_AI_STACK.cmd"), User + TEXT("/.tgg_master_final/ai_runtime/START_TGG_AI_STACK.cmd")},
        {TEXT("tgg_reconnect_runner.py"), User + TEXT("/AppData/Local/TGG/LiveBridge/tgg_reconnect_runner.py")},
        {TEXT("tgg_livebridge_agent.py"), User + TEXT("/AppData/Local/TGG/LiveBridge/tgg_livebridge_agent.py")},
        {TEXT("TGG_NEO_AUTO_NEXT_V139.py"), User + TEXT("/.tgg_master_final/workstation/TGG_NEO_AUTO_NEXT_V139.py")},
        {TEXT("TGG_NEO_AUTOPILOT.ps1"), User + TEXT("/.tgg_master_final/workstation/TGG_NEO_AUTOPILOT.ps1")},
        {TEXT("TGG_NEO_AUTO_CYCLE.ps1"), User + TEXT("/.tgg_master_final/workstation/TGG_NEO_AUTO_CYCLE.ps1")},
        {TEXT("TGG_RAM_MANAGER.ps1"), User + TEXT("/.tgg_master_final/ai_runtime/TGG_RAM_MANAGER.ps1")},
        {TEXT("TGG_CONTROL_REFRESH.ps1"), User + TEXT("/.tgg_master_final/ai_runtime/TGG_CONTROL_REFRESH.ps1")},
        {TEXT("TGG_CONTINUITY_WATCHDOG.ps1"), User + TEXT("/.tgg_master_final/ai_runtime/TGG_CONTINUITY_WATCHDOG.ps1")},
        {TEXT("TGG_POOL_REBOOT_SUPERVISOR.ps1"), User + TEXT("/.tgg_master_final/projects/THE_POOL_ALL_NEW_REBOOT/TGG_POOL_REBOOT_SUPERVISOR.ps1")},
        {TEXT("START_TGG_RDC.cmd"), User + TEXT("/Downloads/TGG_RDC_Studio_Pack/TGG_RDC_Studio_Pack/START_TGG_RDC.cmd")},
        {TEXT("TGG_RDC_Start.ps1"), User + TEXT("/Downloads/TGG_RDC_Studio_Pack/TGG_RDC_Studio_Pack/TGG_RDC_Start.ps1")}
    };

    FString Manifest =
        TEXT("[TGGWorldV025ExternalSnapshot]\n")
        TEXT("Schema=TGG_WORLD_V025_EXTERNAL_SNAPSHOT_V1\n")
        TEXT("ReadOnlySourceCapture=true\n");

    int32 Copied = 0;

    for (const FItem& Item : Items)
    {
        FString Text;
        const bool bLoaded = FFileHelper::LoadFileToString(Text, *Item.Source);
        const FString Dest = Root / (FString(Item.Name) + TEXT(".snapshot.ini"));

        if (bLoaded)
        {
            FTCHARToUTF8 Utf8(*Text);
            const FString Encoded = FBase64::Encode(
                reinterpret_cast<const uint8*>(Utf8.Get()),
                Utf8.Length());

            const FString Envelope = FString::Printf(
                TEXT("[TGGExternalSourceSnapshot]\\n")
                TEXT("Name=%s\\n")
                TEXT("Source=%s\\n")
                TEXT("Encoding=base64-utf8\\n")
                TEXT("Content=%s\\n"),
                Item.Name,
                *Item.Source,
                *Encoded);

            FFileHelper::SaveStringToFile(
                Envelope,
                *Dest,
                FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM);

            Manifest += FString::Printf(
                TEXT("Item_%02d_Name=%s\n")
                TEXT("Item_%02d_Source=%s\n")
                TEXT("Item_%02d_Captured=true\n")
                TEXT("Item_%02d_Chars=%d\n"),
                Copied + 1,
                Item.Name,
                Copied + 1,
                *Item.Source,
                Copied + 1,
                Copied + 1,
                Text.Len());

            ++Copied;
        }
        else
        {
            Manifest += FString::Printf(
                TEXT("Missing_%s=%s\n"),
                Item.Name,
                *Item.Source);
        }
    }

    Manifest += FString::Printf(TEXT("CapturedCount=%d\n"), Copied);

    FFileHelper::SaveStringToFile(
        Manifest,
        *(Root / TEXT("SNAPSHOT_MANIFEST.ini")),
        FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM);
}
