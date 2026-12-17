#include "TGGFidelityShowcaseSubsystem.h"

#include "Components/StaticMeshComponent.h"
#include "Engine/StaticMesh.h"
#include "Engine/StaticMeshActor.h"
#include "Engine/World.h"
#include "GameFramework/Pawn.h"
#include "HAL/FileManager.h"
#include "Kismet/GameplayStatics.h"
#include "Materials/MaterialInterface.h"
#include "Misc/DateTime.h"
#include "Misc/FileHelper.h"

namespace
{
    const TCHAR* StageReceipt = TEXT("C:/Users/mjaco/.tgg_master_final/betalab/candidates/R11_UNREAL_SOURCE_REPAIR/Config/TGG_VFIDELITY_REAL_ASSET_STAGE_RUNTIME.ini");

    struct FStageEntry
    {
        const TCHAR* Label;
        const TCHAR* ObjectPath;
        FVector OffsetCm;
        float DesiredLengthCm;
        float YawDegrees;
    };

    const FStageEntry StageEntries[] =
    {
        { TEXT("TGG_RealCoupe"),
          TEXT("/Game/TGG/Vehicles/Level01/SM_TGG_Player_TGG01_Coupe.SM_TGG_Player_TGG01_Coupe"),
          FVector(1000.0f, 680.0f, 0.0f), 460.0f, 180.0f },
        { TEXT("TGG_PortTerminal"),
          TEXT("/Game/TGG/Level01/Assets/SM_TGG_PortTerminal_A.SM_TGG_PortTerminal_A"),
          FVector(1350.0f, -750.0f, 0.0f), 460.0f, 0.0f },
        { TEXT("TGG_GridPowerNodeA"),
          TEXT("/Game/TGG/Level01/Assets/SM_TGG_GridPowerNode_A.SM_TGG_GridPowerNode_A"),
          FVector(750.0f, 600.0f, 0.0f), 235.0f, 30.0f },
        { TEXT("TGG_PortBarrier"),
          TEXT("/Game/TGG/Level01/Assets/SM_TGG_PortBarrier_A.SM_TGG_PortBarrier_A"),
          FVector(600.0f, -560.0f, 0.0f), 290.0f, 90.0f },
        { TEXT("TGG_PipeRack"),
          TEXT("/Game/TGG/Level01/Assets/SM_TGG_PortPipeRack_A.SM_TGG_PortPipeRack_A"),
          FVector(1450.0f, 780.0f, 0.0f), 400.0f, 0.0f },
    };
}

void UTGGFidelityShowcaseSubsystem::OnWorldBeginPlay(UWorld& InWorld)
{
    Super::OnWorldBeginPlay(InWorld);
    if (!InWorld.IsGameWorld())
    {
        return;
    }
    InWorld.GetTimerManager().SetTimer(
        StageTimer, this, &UTGGFidelityShowcaseSubsystem::StageExistingAssets,
        3.0f, true, 7.0f);
}

void UTGGFidelityShowcaseSubsystem::Deinitialize()
{
    if (UWorld* World = GetWorld())
    {
        World->GetTimerManager().ClearTimer(StageTimer);
    }
    Super::Deinitialize();
}

void UTGGFidelityShowcaseSubsystem::StageExistingAssets()
{
    if (bFinished)
    {
        return;
    }
    UWorld* World = GetWorld();
    if (!World || !World->IsGameWorld())
    {
        return;
    }
    ++Attempts;
    APawn* Pawn = UGameplayStatics::GetPlayerPawn(World, 0);
    if (!Pawn)
    {
        if (Attempts < 5) return;
        const FString MissingPawn = FString::Printf(
            TEXT("[TGGFidelityAssetStage]\nSchema=TGG_REAL_COOKED_ASSET_PLACEMENT_V1\n")
            TEXT("ObservedAtUTC=%s\nStatus=PENDING_NO_PLAYER_PAWN\n")
            TEXT("RequestedObjects=5\nLoadedMeshes=0\nSpawnedMeshes=0\n")
            TEXT("GameComplete=false\nProductionSaveMutated=false\n"),
            *FDateTime::UtcNow().ToIso8601());
        FFileHelper::SaveStringToFile(MissingPawn, StageReceipt,
            FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM);
        bFinished = true;
        World->GetTimerManager().ClearTimer(StageTimer);
        return;
    }

    // Keep demonstration props away from the 3 mission waypoints, roads and player.
    const FVector PawnLocation = Pawn->GetActorLocation();
    const float ReferenceGroundZ = PawnLocation.Z - 105.0f;
    int32 LoadedMeshes = 0;
    int32 SpawnedMeshes = 0;
    FString Observed;

    for (const FStageEntry& Entry : StageEntries)
    {
        UStaticMesh* Mesh = LoadObject<UStaticMesh>(nullptr, Entry.ObjectPath);
        if (!Mesh)
        {
            Observed += FString::Printf(TEXT("%s=ASSET_NOT_LOADABLE\n"), Entry.Label);
            continue;
        }
        ++LoadedMeshes;
        const FBoxSphereBounds Bounds = Mesh->GetBounds();
        const float HalfLength = FMath::Max(1.0f, Bounds.BoxExtent.X);
        const float UniformScale = FMath::Clamp(
            Entry.DesiredLengthCm / (2.0f * HalfLength), 0.15f, 5.0f);
        const float MeshBottom = (Bounds.Origin.Z - Bounds.BoxExtent.Z) * UniformScale;
        const FVector Position(
            PawnLocation.X + Entry.OffsetCm.X,
            PawnLocation.Y + Entry.OffsetCm.Y,
            ReferenceGroundZ - MeshBottom + Entry.OffsetCm.Z);

        AStaticMeshActor* Actor = World->SpawnActor<AStaticMeshActor>(
            Position, FRotator(0.0f, Entry.YawDegrees, 0.0f));
        if (!Actor)
        {
            Observed += FString::Printf(TEXT("%s=SPAWN_FAILED\n"), Entry.Label);
            continue;
        }

        UStaticMeshComponent* Component = Actor->GetStaticMeshComponent();
        Component->SetMobility(EComponentMobility::Movable);
        Component->SetStaticMesh(Mesh);
        Component->SetCollisionEnabled(ECollisionEnabled::NoCollision);
        Component->SetCastShadow(false);
        Actor->SetActorScale3D(FVector(UniformScale));
        Actor->SetActorEnableCollision(false);
        Actor->Tags.AddUnique(FName(TEXT("TGG_FIDELITY_STAGE_V1")));
        ++SpawnedMeshes;
        Observed += FString::Printf(
            TEXT("%s=SPAWNED;Scale=%.3f;MeshHalfX=%.2f;Asset=%s\n"),
            Entry.Label, UniformScale, HalfLength, Entry.ObjectPath);
    }

    FString Output = FString::Printf(
        TEXT("[TGGFidelityAssetStage]\n")
        TEXT("Schema=TGG_REAL_COOKED_ASSET_PLACEMENT_V1\n")
        TEXT("ObservedAtUTC=%s\n")
        TEXT("RuntimeWorld=%s\n")
        TEXT("Status=%s\n")
        TEXT("RequestedObjects=5\n")
        TEXT("LoadedMeshes=%d\n")
        TEXT("SpawnedMeshes=%d\n")
        TEXT("DefaultMapChanged=false\n")
        TEXT("MainGameModeChanged=false\n")
        TEXT("CampaignSaveTouched=false\n")
        TEXT("GameplayMissionChanged=false\n")
        TEXT("LivePreviewFrameReviewed=false\n")
        TEXT("CinematicVisualQualityCertified=false\n")
        TEXT("ProductionSaveMutated=false\n")
        TEXT("GameComplete=false\n\n")
        TEXT("[Placements]\n%s"),
        *FDateTime::UtcNow().ToIso8601(),
        *World->GetMapName(),
        SpawnedMeshes == UE_ARRAY_COUNT(StageEntries) ? TEXT("ALL_STAGE_ASSETS_PRESENT")
          : TEXT("PARTIAL_STAGE_REVIEW"),
        LoadedMeshes, SpawnedMeshes, *Observed);
    FFileHelper::SaveStringToFile(
        Output, StageReceipt, FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM);
    bFinished = true;
    World->GetTimerManager().ClearTimer(StageTimer);
}
