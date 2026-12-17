#include "TGGAutoVisualMissionSubsystem.h"

#include "TGGRebootSaveGame.h"
#include "Components/PointLightComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/Engine.h"
#include "Engine/PointLight.h"
#include "Engine/PostProcessVolume.h"
#include "Engine/StaticMesh.h"
#include "Engine/StaticMeshActor.h"
#include "Engine/World.h"
#include "GameFramework/Pawn.h"
#include "GameFramework/PlayerController.h"
#include "HAL/FileManager.h"
#include "InputCoreTypes.h"
#include "Kismet/GameplayStatics.h"
#include "Misc/DateTime.h"
#include "Misc/FileHelper.h"
#include "UnrealClient.h"

namespace
{
    const TCHAR* ReceiptPath =
        TEXT("C:/Users/mjaco/.tgg_master_final/betalab/candidates/R11_UNREAL_SOURCE_REPAIR/Config/TGG_VGFX01_RUNTIME.ini");
    const TCHAR* CompatibilityReceiptPath =
        TEXT("C:/Users/mjaco/.tgg_master_final/betalab/candidates/R11_UNREAL_SOURCE_REPAIR/Config/TGG_VGFX01_INTERACTIVE_MISSION_RUNTIME.ini");
    const TCHAR* ScreenshotPath =
        TEXT("C:/Users/mjaco/.tgg_master_final/betalab/candidates/R11_UNREAL_SOURCE_REPAIR/Config/TGG_VGFX01_BOOT.png");
    const TCHAR* IsolatedSlot = TEXT("TGG_VGFX01_NEON_CIRCUIT_ONLY");
    const TCHAR* MissionTracePath =
        TEXT("C:/Users/mjaco/.tgg_master_final/betalab/candidates/R11_UNREAL_SOURCE_REPAIR/Config/TGG_VGFX01_MISSION_TRACE.ini");
}

void UTGGAutoVisualMissionSubsystem::OnWorldBeginPlay(UWorld& InWorld)
{
    Super::OnWorldBeginPlay(InWorld);
    if (!InWorld.IsGameWorld())
    {
        return;
    }
    WriteReceipt(TEXT("WORLD_BEGIN_PLAY"));
    InWorld.GetTimerManager().SetTimer(
        VerificationTimer, this, &UTGGAutoVisualMissionSubsystem::TickAuto,
        0.10f, true, 1.5f);
}

void UTGGAutoVisualMissionSubsystem::Deinitialize()
{
    if (UWorld* World = GetWorld())
    {
        World->GetTimerManager().ClearTimer(VerificationTimer);
    }
    Super::Deinitialize();
}

void UTGGAutoVisualMissionSubsystem::SpawnBeacon(
    const FVector& At, const FLinearColor& LightColor)
{
    UWorld* World = GetWorld();
    if (!World)
    {
        return;
    }
    if (APointLight* Light = World->SpawnActor<APointLight>(
            At + FVector(0.0f, 0.0f, 180.0f), FRotator::ZeroRotator))
    {
        if (UPointLightComponent* Component = Cast<UPointLightComponent>(Light->GetLightComponent()))
        {
            Component->SetLightColor(LightColor);
            Component->SetIntensity(4400.0f);
            Component->SetAttenuationRadius(1000.0f);
            Component->SetCastShadows(false);
        }
    }

    UStaticMesh* Cube = LoadObject<UStaticMesh>(
        nullptr, TEXT("/Engine/BasicShapes/Cube.Cube"));
    if (Cube)
    {
        if (AStaticMeshActor* Marker = World->SpawnActor<AStaticMeshActor>(
                At + FVector(0.0f, 0.0f, 110.0f),
                FRotator::ZeroRotator))
        {
            UStaticMeshComponent* Mesh = Marker->GetStaticMeshComponent();
            Mesh->SetMobility(EComponentMobility::Movable);
            Mesh->SetStaticMesh(Cube);
            Mesh->SetCollisionEnabled(ECollisionEnabled::NoCollision);
            Mesh->SetCastShadow(false);
            Marker->SetActorScale3D(FVector(0.15f, 0.15f, 2.2f));
            Marker->SetActorEnableCollision(false);
        }
    }
}

void UTGGAutoVisualMissionSubsystem::InitializeScene(APawn* PlayerPawn)
{
    UWorld* World = GetWorld();
    if (!World || !PlayerPawn || bSceneInitialized)
    {
        return;
    }
    bSceneInitialized = true;
    SpawnOrigin = PlayerPawn->GetActorLocation();

    Waypoints.Add(SpawnOrigin + FVector(550.0f, 0.0f, 0.0f));
    Waypoints.Add(SpawnOrigin + FVector(1050.0f, 400.0f, 0.0f));
    Waypoints.Add(SpawnOrigin + FVector(1500.0f, -350.0f, 0.0f));

    SpawnBeacon(Waypoints[0], FLinearColor(0.02f, 0.85f, 1.0f));
    SpawnBeacon(Waypoints[1], FLinearColor(1.0f, 0.05f, 0.8f));
    SpawnBeacon(Waypoints[2], FLinearColor(0.35f, 1.0f, 0.15f));

    if (APostProcessVolume* Volume = World->SpawnActor<APostProcessVolume>(
            SpawnOrigin, FRotator::ZeroRotator))
    {
        Volume->bUnbound = true;
        Volume->bEnabled = true;
        Volume->BlendWeight = 0.45f;
        Volume->Priority = 1.0f;
        Volume->Settings.bOverride_BloomIntensity = true;
        Volume->Settings.BloomIntensity = 0.8f;
        Volume->Settings.bOverride_VignetteIntensity = true;
        Volume->Settings.VignetteIntensity = 0.25f;
        Volume->Settings.bOverride_ColorSaturation = true;
        Volume->Settings.ColorSaturation = FVector4(1.05f, 1.03f, 1.10f, 1.0f);
    }

    if (UGameplayStatics::DoesSaveGameExist(IsolatedSlot, 0))
    {
        const UTGGRebootSaveGame* Old = Cast<UTGGRebootSaveGame>(
            UGameplayStatics::LoadGameFromSlot(IsolatedSlot, 0));
        if (Old && Old->CoresCollected >= 0 && Old->CoresCollected <= 3)
        {
            MissionStage = Old->CoresCollected;
            bLoadedPriorSave = true;
        }
    }
    FScreenshotRequest::RequestScreenshot(
        FString(ScreenshotPath), false, false);
    WriteReceipt(TEXT("SCENE_INITIALIZED_SCREENSHOT_REQUESTED"));
}

void UTGGAutoVisualMissionSubsystem::SaveAndVerify(APawn* PlayerPawn)
{
    UTGGRebootSaveGame* Save = Cast<UTGGRebootSaveGame>(
        UGameplayStatics::CreateSaveGameObject(
            UTGGRebootSaveGame::StaticClass()));
    bSavedStateRoundTrip = false;
    if (Save && PlayerPawn)
    {
        Save->CoresCollected = MissionStage;
        Save->LastPlayerLocation = PlayerPawn->GetActorLocation();
        Save->bCampaignComplete = MissionStage == 3;
        const bool bSaved =
            UGameplayStatics::SaveGameToSlot(Save, IsolatedSlot, 0);
        const UTGGRebootSaveGame* Loaded = bSaved
            ? Cast<UTGGRebootSaveGame>(
                UGameplayStatics::LoadGameFromSlot(IsolatedSlot, 0))
            : nullptr;
        bSavedStateRoundTrip = Loaded
            && Loaded->CoresCollected == MissionStage
            && Loaded->bCampaignComplete == (MissionStage == 3)
            && Loaded->LastPlayerLocation.Equals(
                Save->LastPlayerLocation, 0.05f);
    }
    WriteReceipt(
        bSavedStateRoundTrip
            ? TEXT("CHECKPOINT_SAVE_LOAD_PASS")
            : TEXT("CHECKPOINT_SAVE_LOAD_FAIL"));
}

void UTGGAutoVisualMissionSubsystem::TickAuto()
{
    UWorld* World = GetWorld();
    if (!World)
    {
        return;
    }
    ++TickCount;
    APlayerController* PC = World->GetFirstPlayerController();
    APawn* Pawn = PC ? PC->GetPawn() : nullptr;
    if (!bSceneInitialized && Pawn)
    {
        InitializeScene(Pawn);
    }

    if (bSceneInitialized && Pawn && PC)
    {
        if (GEngine)
        {
            const FString Text = MissionStage >= 3
                ? TEXT("TGG NEON CIRCUIT COMPLETE | SAVE AUDIT RECORDED")
                : FString::Printf(
                    TEXT("NEON CIRCUIT %d/3 | Approach light and press or hold E"),
                    MissionStage + 1);
            GEngine->AddOnScreenDebugMessage(
                42157, 0.18f, FColor::Cyan, Text);
        }

        const bool bPressed = PC->IsInputKeyDown(EKeys::E);
        // Accept both tapping E near a beacon and holding E while approaching.
        // The previous rising-edge-only requirement could leave the mission
        // stuck at stage zero despite the on-screen "HOLD E" instruction.
        const bool bInBeaconRange =
            MissionStage < Waypoints.Num() &&
            FVector::Dist2D(
                Pawn->GetActorLocation(), Waypoints[MissionStage]) < 260.0f;
        if (bPressed && bInBeaconRange)
        {
            const int32 PreviousStage = MissionStage;
            const float InteractionDistance = FVector::Dist2D(
                Pawn->GetActorLocation(), Waypoints[PreviousStage]);
            ++MissionStage;
            SaveAndVerify(Pawn);
            // Append an event only after observing the in-game E-key state
            // and proximity. This is not a simulated gameplay PASS.
            const FString Event = FString::Printf(
                TEXT("\n[BeaconEvent_%d_%lld]\n")
                TEXT("ObservedAtUTC=%s\n")
                TEXT("PreviousStage=%d\n")
                TEXT("NewStage=%d\n")
                TEXT("InputEKeyDownObserved=true\n")
                TEXT("WithinBeaconRange=true\n")
                TEXT("InteractionDistanceCm=%.1f\n")
                TEXT("IsolatedSaveRoundTripPass=%s\n")
                TEXT("ProductionSaveMutated=false\n"),
                MissionStage,
                static_cast<long long>(FDateTime::UtcNow().ToUnixTimestamp()),
                *FDateTime::UtcNow().ToIso8601(),
                PreviousStage, MissionStage, InteractionDistance,
                bSavedStateRoundTrip ? TEXT("true") : TEXT("false"));
            FFileHelper::SaveStringToFile(
                Event, MissionTracePath,
                FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM,
                &IFileManager::Get(), FILEWRITE_Append);
        }
        bPreviousInteractPressed = bPressed;
    }

    if (TickCount % 100 == 0)
    {
        WriteReceipt(TEXT("RUNTIME_HEARTBEAT"));
    }
}

void UTGGAutoVisualMissionSubsystem::WriteReceipt(
    const TCHAR* EventLabel) const
{
    const bool bScreenshotExists =
        IFileManager::Get().FileExists(ScreenshotPath);
    const FString Json = FString::Printf(
        TEXT("{\n")
        TEXT("  \"schema\":\"TGG_VGFX01_AUTO_RUNTIME_V1\",\n")
        TEXT("  \"observed_at_utc\":\"%s\",\n")
        TEXT("  \"event\":\"%s\",\n")
        TEXT("  \"scene_initialized\":%s,\n")
        TEXT("  \"beacon_count\":%d,\n")
        TEXT("  \"mission_stage\":%d,\n")
        TEXT("  \"mission_completed\":%s,\n")
        TEXT("  \"isolated_save_roundtrip_pass\":%s,\n")
        TEXT("  \"prior_save_loaded_on_boot\":%s,\n")
        TEXT("  \"screenshot_file_exists\":%s,\n")
        TEXT("  \"screenshot_pixels_reviewed\":false,\n")
        TEXT("  \"production_save_mutated\":false,\n")
        TEXT("  \"game_complete\":false\n")
        TEXT("}\n"),
        *FDateTime::UtcNow().ToIso8601(),
        EventLabel,
        bSceneInitialized ? TEXT("true") : TEXT("false"),
        Waypoints.Num(),
        MissionStage,
        MissionStage >= 3 ? TEXT("true") : TEXT("false"),
        bSavedStateRoundTrip ? TEXT("true") : TEXT("false"),
        bLoadedPriorSave ? TEXT("true") : TEXT("false"),
        bScreenshotExists ? TEXT("true") : TEXT("false"));
    FFileHelper::SaveStringToFile(
        Json, ReceiptPath,
        FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM);
    FFileHelper::SaveStringToFile(
        Json, CompatibilityReceiptPath,
        FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM);
}
