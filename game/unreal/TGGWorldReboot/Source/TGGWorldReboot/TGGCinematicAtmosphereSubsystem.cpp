#include "TGGCinematicAtmosphereSubsystem.h"

#include "Components/ExponentialHeightFogComponent.h"
#include "Engine/ExponentialHeightFog.h"
#include "Engine/PostProcessVolume.h"
#include "Engine/World.h"
#include "EngineUtils.h"
#include "GameFramework/Pawn.h"
#include "Kismet/GameplayStatics.h"
#include "Misc/DateTime.h"
#include "Misc/FileHelper.h"

namespace
{
    const TCHAR* ReportPath =
        TEXT("C:/Users/mjaco/.tgg_master_final/betalab/candidates/R11_UNREAL_SOURCE_REPAIR/Config/TGG_VFIDELITY_CINEMATIC_RUNTIME.ini");
}

void UTGGCinematicAtmosphereSubsystem::OnWorldBeginPlay(UWorld& InWorld)
{
    Super::OnWorldBeginPlay(InWorld);
    if (!InWorld.IsGameWorld()) return;

    const bool bEntryMap = InWorld.GetMapName().EndsWith(TEXT("Entry"));
    // Write an early receipt before the delayed effect so a missing map,
    // delayed timer, or later failure is distinguishable from successful art.
    const FString Preflight = FString::Printf(
        TEXT("[TGGCinematicAtmosphere]\n")
        TEXT("Schema=TGG_CINEMATIC_PREFLIGHT_V1\n")
        TEXT("ObservedAtUTC=%s\n")
        TEXT("Status=%s\n")
        TEXT("World=%s\n")
        TEXT("TimerScheduled=%s\n")
        TEXT("DelaySeconds=20\n")
        TEXT("AddedFog=false\n")
        TEXT("AddedPostProcessVolume=false\n")
        TEXT("VisualPixelsVerified=false\n")
        TEXT("ProductionSaveChanged=false\n")
        TEXT("GameComplete=false\n"),
        *FDateTime::UtcNow().ToIso8601(),
        bEntryMap ? TEXT("SCHEDULED_PENDING_20_SECONDS")
                  : TEXT("SKIPPED_NOT_ENTRY_WORLD"),
        *InWorld.GetMapName(),
        bEntryMap ? TEXT("true") : TEXT("false"));
    FFileHelper::SaveStringToFile(
        Preflight, ReportPath,
        FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM);
    if (!bEntryMap) return;

    // Wait until mission volume, geometry, and material presentation are stable.
    InWorld.GetTimerManager().SetTimer(
        CinematicTimer, this,
        &UTGGCinematicAtmosphereSubsystem::ActivateCinematicPass,
        20.0f, false);
}

void UTGGCinematicAtmosphereSubsystem::Deinitialize()
{
    if (UWorld* World = GetWorld())
    {
        World->GetTimerManager().ClearTimer(CinematicTimer);
    }
    Super::Deinitialize();
}

void UTGGCinematicAtmosphereSubsystem::ActivateCinematicPass()
{
    UWorld* World = GetWorld();
    if (!World || !World->IsGameWorld()) return;
    const APawn* Player = UGameplayStatics::GetPlayerPawn(World, 0);
    bool bCreatedFog = false;
    bool bCreatedGrade = false;
    int32 ExistingFog = 0;
    int32 ExistingPostVolumes = 0;

    if (Player)
    {
        for (TActorIterator<AExponentialHeightFog> It(World); It; ++It)
        {
            ++ExistingFog;
        }
        for (TActorIterator<APostProcessVolume> It(World); It; ++It)
        {
            ++ExistingPostVolumes;
        }

        // Only one low-density, NON-volumetric fog component if none exists.
        // Do not modify existing weather/fog systems.
        if (ExistingFog == 0)
        {
            AExponentialHeightFog* Fog = World->SpawnActor<AExponentialHeightFog>(
                Player->GetActorLocation(), FRotator::ZeroRotator);
            if (Fog)
            {
                if (UExponentialHeightFogComponent* FogComponent = Fog->GetComponent())
                {
                    FogComponent->SetFogDensity(0.009f);
                    FogComponent->SetFogHeightFalloff(0.16f);
                    FogComponent->SetFogInscatteringColor(
                        FLinearColor(0.035f, 0.085f, 0.13f, 1.0f));
                    bCreatedFog = true;
                }
            }
        }

        APostProcessVolume* Grade = World->SpawnActor<APostProcessVolume>(
            Player->GetActorLocation(), FRotator::ZeroRotator);
        if (Grade)
        {
            // Weight and contrast capped to protect existing mission grading.
            Grade->bUnbound = true;
            Grade->bEnabled = true;
            Grade->Priority = 2.0f;
            Grade->BlendWeight = 0.28f;
            Grade->Settings.bOverride_BloomIntensity = true;
            Grade->Settings.BloomIntensity = 0.58f;
            Grade->Settings.bOverride_VignetteIntensity = true;
            Grade->Settings.VignetteIntensity = 0.22f;
            Grade->Settings.bOverride_ColorSaturation = true;
            Grade->Settings.ColorSaturation =
                FVector4(0.97f, 0.98f, 1.02f, 1.0f);
            Grade->Settings.bOverride_ColorContrast = true;
            Grade->Settings.ColorContrast =
                FVector4(1.05f, 1.05f, 1.06f, 1.0f);
            bCreatedGrade = true;
        }
    }

    const FString Status = !Player ? TEXT("PENDING_NO_PLAYER")
        : (bCreatedGrade ? TEXT("CINEMATIC_GRADE_ACTIVATED") :
            TEXT("PENDING_NO_POST_PROCESS_VOLUME"));
    const FString Report = FString::Printf(
        TEXT("[TGGCinematicAtmosphere]\n")
        TEXT("Schema=TGG_CINEMATIC_ATMOSPHERE_RUNTIME_V1\n")
        TEXT("ObservedAtUTC=%s\n")
        TEXT("Status=%s\n")
        TEXT("World=%s\n")
        TEXT("PlayerObserved=%s\n")
        TEXT("ExistingFogActors=%d\n")
        TEXT("ExistingPostProcessVolumes=%d\n")
        TEXT("AddedFog=%s\n")
        TEXT("AddedPostProcessVolume=%s\n")
        TEXT("FogDensityTarget=0.009\n")
        TEXT("BlendWeightTarget=0.28\n")
        TEXT("ActorCountAddedMax=2\n")
        TEXT("VolumetricFogEnabledByThisPass=false\n")
        TEXT("GameplayActorsModified=false\n")
        TEXT("TrafficOrMissionsModified=false\n")
        TEXT("CollisionChanged=false\n")
        TEXT("InputOrCameraModified=false\n")
        TEXT("ProductionSaveChanged=false\n")
        TEXT("LiveVisualReviewed=false\n")
        TEXT("PerformanceCertified=false\n")
        TEXT("CinematicArtCertified=false\n")
        TEXT("GameComplete=false\n"),
        *FDateTime::UtcNow().ToIso8601(), *Status,
        *World->GetMapName(), Player ? TEXT("true") : TEXT("false"),
        ExistingFog, ExistingPostVolumes,
        bCreatedFog ? TEXT("true") : TEXT("false"),
        bCreatedGrade ? TEXT("true") : TEXT("false"));
    FFileHelper::SaveStringToFile(
        Report, ReportPath,
        FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM);
}