#include "TGGFidelitySurfacePassSubsystem.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/StaticMesh.h"
#include "Engine/StaticMeshActor.h"
#include "Engine/World.h"
#include "EngineUtils.h"
#include "GameFramework/Pawn.h"
#include "HAL/FileManager.h"
#include "Kismet/GameplayStatics.h"
#include "Materials/MaterialInterface.h"
#include "Misc/DateTime.h"
#include "Misc/FileHelper.h"

namespace
{
    const TCHAR* SurfaceReceipt =
        TEXT("C:/Users/mjaco/.tgg_master_final/betalab/candidates/R11_UNREAL_SOURCE_REPAIR/Config/TGG_VFIDELITY_SURFACE_PASS_RUNTIME.ini");
    constexpr int32 MaxCandidates = 2000;
    constexpr int32 MaxChanges = 700;
    constexpr int32 BatchSize = 30;
}

void UTGGFidelitySurfacePassSubsystem::OnWorldBeginPlay(UWorld& InWorld)
{
    Super::OnWorldBeginPlay(InWorld);
    if (!InWorld.IsGameWorld()) return;
    // Run after GameMode city creation, mission beacons, prop showcase and census.
    InWorld.GetTimerManager().SetTimer(
        StartTimer, this, &UTGGFidelitySurfacePassSubsystem::CollectCandidates,
        16.0f, false);
}

void UTGGFidelitySurfacePassSubsystem::Deinitialize()
{
    if (UWorld* World = GetWorld())
    {
        World->GetTimerManager().ClearTimer(StartTimer);
        World->GetTimerManager().ClearTimer(WorkTimer);
    }
    Candidates.Empty();
    Super::Deinitialize();
}

void UTGGFidelitySurfacePassSubsystem::CollectCandidates()
{
    UWorld* World = GetWorld();
    if (!World || !World->IsGameWorld() || bStarted) return;
    bStarted = true;

    WetConcrete = LoadObject<UMaterialInterface>(
        nullptr, TEXT("/Game/TGG/Level01/Assets/M_TGG_WetConcrete.M_TGG_WetConcrete"));
    Gunmetal = LoadObject<UMaterialInterface>(
        nullptr, TEXT("/Game/TGG/Level01/Assets/M_TGG_DarkGunmetal.M_TGG_DarkGunmetal"));
    Steel = LoadObject<UMaterialInterface>(
        nullptr, TEXT("/Game/TGG/Level01/Assets/M_TGG_BrushedSteel.M_TGG_BrushedSteel"));

    if (!WetConcrete || !Gunmetal || !Steel)
    {
        WriteReceipt(TEXT("BLOCKED_REQUIRED_MATERIAL_MISSING"));
        return;
    }
    const APawn* Player = UGameplayStatics::GetPlayerPawn(World, 0);
    if (!Player)
    {
        WriteReceipt(TEXT("BLOCKED_NO_PLAYER"));
        return;
    }
    // Leave player, beacons, and previously staged real TGG assets unchanged.
    const FVector PlayerLocation = Player->GetActorLocation();
    for (TActorIterator<AStaticMeshActor> It(World); It; ++It)
    {
        AStaticMeshActor* Actor = *It;
        if (!Actor || Actor->ActorHasTag(FName(TEXT("TGG_FIDELITY_STAGE_V1"))))
            continue;
        UStaticMeshComponent* Component = Actor->GetStaticMeshComponent();
        const UStaticMesh* Mesh = Component ? Component->GetStaticMesh() : nullptr;
        if (!Mesh || !Mesh->GetPathName().StartsWith(TEXT("/Engine/BasicShapes/Cube.")))
            continue;
        const FVector Extent = Component->Bounds.BoxExtent * 2.0f;
        const double XY = FMath::Max(Extent.X, Extent.Y);
        // Excludes thin mission beacons and minor props, retains road/large architecture.
        if (XY < 240.0 || FVector::Dist2D(PlayerLocation, Actor->GetActorLocation()) > 11000.0)
            continue;
        Candidates.Add(Actor);
        if (Candidates.Num() >= MaxCandidates) break;
    }
    WriteReceipt(TEXT("STAGED_PENDING_MATERIAL_APPLICATION"));
    World->GetTimerManager().SetTimer(
        WorkTimer, this, &UTGGFidelitySurfacePassSubsystem::ProcessBatch,
        0.15f, true);
}

void UTGGFidelitySurfacePassSubsystem::ProcessBatch()
{
    UWorld* World = GetWorld();
    if (!World) return;
    int32 ThisBatch = 0;
    while (Cursor < Candidates.Num() && ThisBatch++ < BatchSize &&
        RoadChanged + FacadeChanged + UtilityChanged < MaxChanges)
    {
        AStaticMeshActor* Actor = Candidates[Cursor++].Get();
        if (!Actor) { ++MeshSkipped; continue; }
        UStaticMeshComponent* Mesh = Actor->GetStaticMeshComponent();
        if (!Mesh) { ++MeshSkipped; continue; }
        const FVector Size = Mesh->Bounds.BoxExtent * 2.0f;
        UMaterialInterface* Material = nullptr;

        if (Size.Z < 125.0f &&
            FMath::Min(Size.X, Size.Y) >= 200.0f)
        {
            Material = WetConcrete;
            ++RoadChanged;  // Roadlike flat surface classification, not confirmed road.
        }
        else if (Size.Z > 340.0f &&
            FMath::Max(Size.X, Size.Y) >= 250.0f)
        {
            Material = Gunmetal;
            ++FacadeChanged; // Large vertical cube classification.
        }
        else if (FMath::Max(Size.X, Size.Y) >= 350.0f)
        {
            Material = Steel;
            ++UtilityChanged;
        }
        else
        {
            ++MeshSkipped;
        }
        if (Material)
        {
            // Visual only: no transforms, collision, physics, input or saves.
            Mesh->SetMaterial(0, Material);
        }
    }
    if (Cursor >= Candidates.Num() ||
        RoadChanged + FacadeChanged + UtilityChanged >= MaxChanges)
    {
        World->GetTimerManager().ClearTimer(WorkTimer);
        WriteReceipt(TEXT("MATERIAL_PASS_APPLIED_NOT_VISUALLY_CERTIFIED"));
        Candidates.Empty();
    }
}

void UTGGFidelitySurfacePassSubsystem::WriteReceipt(const FString& State) const
{
    const FString S = FString::Printf(
        TEXT("[TGGFidelitySurfacePass]\n")
        TEXT("Schema=TGG_VFIDELITY_SURFACE_PASS_V1\n")
        TEXT("ObservedAtUTC=%s\nState=%s\n")
        TEXT("CandidateBasicShapeCubes=%d\nProcessedCandidates=%d\n")
        TEXT("FlatWetConcrete=%d\nLargeGunmetal=%d\nOtherBrushedSteel=%d\n")
        TEXT("Skipped=%d\nMaxChanges=%d\nBatchSize=%d\n")
        TEXT("RealMaterialsLoaded=%s\n")
        TEXT("PlayerMeshChanged=false\nBeaconLogicChanged=false\n")
        TEXT("ActorPositionsChanged=false\nCollisionsChanged=false\n")
        TEXT("ProductionSaveChanged=false\nSourceBaselineOverwritten=false\n")
        TEXT("VisualPixelsVerified=false\nArtQualityCertified=false\n")
        TEXT("GameComplete=false\n"),
        *FDateTime::UtcNow().ToIso8601(), *State, Candidates.Num(), Cursor,
        RoadChanged, FacadeChanged, UtilityChanged, MeshSkipped, MaxChanges,
        BatchSize,
        (WetConcrete && Gunmetal && Steel) ? TEXT("true") : TEXT("false"));
    FFileHelper::SaveStringToFile(
        S, SurfaceReceipt, FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM);
}
