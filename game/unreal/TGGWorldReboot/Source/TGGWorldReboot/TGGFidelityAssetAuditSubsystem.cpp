#include "TGGFidelityAssetAuditSubsystem.h"
#include "Engine/StaticMesh.h"
#include "AssetRegistry/AssetRegistryModule.h"
#include "AssetRegistry/AssetData.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/StaticMeshActor.h"
#include "Engine/World.h"
#include "EngineUtils.h"
#include "HAL/FileManager.h"
#include "Misc/DateTime.h"
#include "Misc/FileHelper.h"
#include "Modules/ModuleManager.h"
#include "TimerManager.h"

namespace
{
    // Read-only visual asset census. Does not alter actors or launch services.
    const TCHAR* ReportPath = TEXT("C:/Users/mjaco/.tgg_master_final/betalab/candidates/R11_UNREAL_SOURCE_REPAIR/Config/TGG_VFidelity_Asset_Census.ini");
}

void UTGGFidelityAssetAuditSubsystem::OnWorldBeginPlay(UWorld& InWorld)
{
    Super::OnWorldBeginPlay(InWorld);
    if (!InWorld.IsGameWorld())
    {
        return;
    }
    // The GameMode creates city actors during BeginPlay. Delay counting until
    // after all game-mode and staged mesh actors have populated the world.
    InWorld.GetTimerManager().SetTimer(
        CensusTimer, this, &UTGGFidelityAssetAuditSubsystem::CollectCensus,
        12.0f, false);
}

void UTGGFidelityAssetAuditSubsystem::CollectCensus()
{
    UWorld* World = GetWorld();
    if (!World || !World->IsGameWorld()) return;

    int32 StaticMeshActors = 0;
    int32 EngineBasicShapeActors = 0;
    int32 GameMeshActors = 0;
    int32 UnknownMeshActors = 0;
    TArray<FString> GameMeshesObserved;

    for (TActorIterator<AStaticMeshActor> It(World); It; ++It)
    {
        ++StaticMeshActors;
        const UStaticMeshComponent* Component = It->GetStaticMeshComponent();
        const UStaticMesh* Mesh = Component ? Component->GetStaticMesh() : nullptr;
        if (!Mesh)
        {
            ++UnknownMeshActors;
            continue;
        }
        const FString MeshPath = Mesh->GetPathName();
        if (MeshPath.StartsWith(TEXT("/Engine/BasicShapes/")))
        {
            ++EngineBasicShapeActors;
        }
        else if (MeshPath.StartsWith(TEXT("/Game/")))
        {
            ++GameMeshActors;
            if (GameMeshesObserved.Num() < 40 && !GameMeshesObserved.Contains(MeshPath))
            {
                GameMeshesObserved.Add(MeshPath);
            }
        }
    }

    TArray<FAssetData> Assets;
    FAssetRegistryModule& Module =
        FModuleManager::LoadModuleChecked<FAssetRegistryModule>(TEXT("AssetRegistry"));
    Module.Get().GetAssetsByPath(FName(TEXT("/Game/TGG")), Assets, true);
    int32 MeshCount = 0;
    int32 MaterialCount = 0;
    int32 TextureCount = 0;
    int32 OtherCount = 0;
    TArray<FString> Examples;
    for (const FAssetData& Item : Assets)
    {
        const FString ClassName = Item.AssetClassPath.GetAssetName().ToString();
        if (ClassName.Contains(TEXT("Mesh"))) ++MeshCount;
        else if (ClassName.Contains(TEXT("Material"))) ++MaterialCount;
        else if (ClassName.Contains(TEXT("Texture"))) ++TextureCount;
        else ++OtherCount;
        if (Examples.Num() < 70)
        {
            Examples.Add(ClassName + TEXT(" | ") + Item.GetSoftObjectPath().ToString());
        }
    }

    FString Output = FString::Printf(
        TEXT("[TGGVFidelityAssetCensus]\n")
        TEXT("Schema=TGG_VFIDELITY_REAL_RUNTIME_ASSET_CENSUS_V1\n")
        TEXT("ObservedAtUTC=%s\n")
        TEXT("World=%s\n")
        TEXT("StaticMeshActors=%d\n")
        TEXT("BasicShapeActors=%d\n")
        TEXT("GameMeshActors=%d\n")
        TEXT("MissingMeshActors=%d\n")
        TEXT("CookedTGGAssetRegistryTotal=%d\n")
        TEXT("CookedMeshes=%d\nCookedMaterials=%d\nCookedTextures=%d\nCookedOthers=%d\n")
        TEXT("AuditMode=READ_ONLY\n")
        TEXT("ScreenshotReviewed=false\n")
        TEXT("AssetReplacementInstalled=false\n")
        TEXT("ProductionSavesChanged=false\n")
        TEXT("GameComplete=false\n\n[ObservedGameMeshes]\n"),
        *FDateTime::UtcNow().ToIso8601(),
        *World->GetMapName(),
        StaticMeshActors, EngineBasicShapeActors, GameMeshActors, UnknownMeshActors,
        Assets.Num(), MeshCount, MaterialCount, TextureCount, OtherCount);
    for (int32 i = 0; i < GameMeshesObserved.Num(); ++i)
    {
        Output += FString::Printf(TEXT("Mesh_%02d=%s\n"), i + 1, *GameMeshesObserved[i]);
    }
    Output += TEXT("\n[CookedTGGAssetExamples]\n");
    for (int32 i = 0; i < Examples.Num(); ++i)
    {
        Output += FString::Printf(TEXT("Asset_%02d=%s\n"), i + 1, *Examples[i]);
    }
    FFileHelper::SaveStringToFile(
        Output, ReportPath, FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM);
}
