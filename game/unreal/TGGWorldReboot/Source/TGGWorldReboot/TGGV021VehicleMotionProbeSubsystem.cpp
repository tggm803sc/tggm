#include "TGGV021VehicleMotionProbeSubsystem.h"

#include "TGGRebootVehicle.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/World.h"
#include "EngineUtils.h"
#include "HAL/PlatformTime.h"
#include "Misc/FileHelper.h"

void UTGGV021VehicleMotionProbeSubsystem::OnWorldBeginPlay(UWorld& InWorld)
{
    Super::OnWorldBeginPlay(InWorld);

    if (!InWorld.IsGameWorld())
    {
        return;
    }

    ResolveTarget();

    InWorld.GetTimerManager().SetTimer(
        SampleTimer,
        this,
        &UTGGV021VehicleMotionProbeSubsystem::SampleMotion,
        0.25f,
        true,
        1.0f);
}

void UTGGV021VehicleMotionProbeSubsystem::ResolveTarget()
{
    UWorld* World = GetWorld();
    if (!World)
    {
        return;
    }

    for (TActorIterator<ATGGRebootVehicle> It(World); It; ++It)
    {
        TargetVehicle = *It;
        break;
    }

    if (!TargetVehicle.IsValid())
    {
        return;
    }

    TArray<UStaticMeshComponent*> Components;
    TargetVehicle->GetComponents<UStaticMeshComponent>(Components);

    for (UStaticMeshComponent* Component : Components)
    {
        if (!Component)
        {
            continue;
        }

        const FString Name = Component->GetName();
        if (Name == TEXT("FrontLeftWheel"))
        {
            FrontLeftWheel = Component;
        }
        else if (Name == TEXT("Body"))
        {
            Body = Component;
        }
    }
}

void UTGGV021VehicleMotionProbeSubsystem::SampleMotion()
{
    if (!TargetVehicle.IsValid() || !FrontLeftWheel.IsValid() || !Body.IsValid())
    {
        ResolveTarget();
    }

    if (!TargetVehicle.IsValid() || !FrontLeftWheel.IsValid() || !Body.IsValid())
    {
        FinalizeReceipt();
        if (UWorld* World = GetWorld())
        {
            World->GetTimerManager().ClearTimer(SampleTimer);
        }
        return;
    }

    Times.Add(FPlatformTime::Seconds());
    WheelYaw.Add(FrontLeftWheel->GetRelativeRotation().Yaw);
    BodyZ.Add(Body->GetRelativeLocation().Z);
    ActorLocations.Add(TargetVehicle->GetActorLocation());

    ++SampleIndex;

    if (SampleIndex >= RequiredSamples)
    {
        if (UWorld* World = GetWorld())
        {
            World->GetTimerManager().ClearTimer(SampleTimer);
        }
        FinalizeReceipt();
    }
}

void UTGGV021VehicleMotionProbeSubsystem::FinalizeReceipt()
{
    const FString ReceiptPath =
        TEXT("C:/Users/mjaco/.tgg_master_final/betalab/candidates/R11_UNREAL_SOURCE_REPAIR/Config/TGG_V021_VEHICLE_MOTION_QA_RECEIPT.ini");

    const bool bTargetReady =
        TargetVehicle.IsValid() &&
        FrontLeftWheel.IsValid() &&
        Body.IsValid();

    double WheelMin = DBL_MAX;
    double WheelMax = -DBL_MAX;
    double BodyMin = DBL_MAX;
    double BodyMax = -DBL_MAX;

    for (double V : WheelYaw)
    {
        WheelMin = FMath::Min(WheelMin, V);
        WheelMax = FMath::Max(WheelMax, V);
    }

    for (double V : BodyZ)
    {
        BodyMin = FMath::Min(BodyMin, V);
        BodyMax = FMath::Max(BodyMax, V);
    }

    double TravelDistance = 0.0;
    if (ActorLocations.Num() >= 2)
    {
        TravelDistance = FVector::Distance(ActorLocations[0], ActorLocations.Last());
    }

    const double WheelRange = WheelYaw.Num() > 1 ? (WheelMax - WheelMin) : 0.0;
    const double SuspensionRange = BodyZ.Num() > 1 ? (BodyMax - BodyMin) : 0.0;

    const bool bWheelMotion = WheelYaw.Num() == RequiredSamples && WheelRange > 5.0;
    const bool bSuspensionMotion = BodyZ.Num() == RequiredSamples && SuspensionRange > 0.25;
    const bool bVehicleMotion = ActorLocations.Num() == RequiredSamples && TravelDistance > 25.0;

    const bool bPass =
        bTargetReady &&
        Times.Num() == RequiredSamples &&
        bWheelMotion &&
        bSuspensionMotion &&
        bVehicleMotion;

    FString SampleLines;
    for (int32 I = 0; I < Times.Num(); ++I)
    {
        const FVector Location = ActorLocations.IsValidIndex(I) ? ActorLocations[I] : FVector::ZeroVector;
        const double W = WheelYaw.IsValidIndex(I) ? WheelYaw[I] : 0.0;
        const double Z = BodyZ.IsValidIndex(I) ? BodyZ[I] : 0.0;

        SampleLines += FString::Printf(
            TEXT("Sample_%02d=Time:%.6f|WheelYaw:%.3f|BodyZ:%.3f|Actor:%.2f,%.2f,%.2f\n"),
            I,
            Times[I],
            W,
            Z,
            Location.X,
            Location.Y,
            Location.Z);
    }

    const FString Receipt = FString::Printf(
        TEXT("[TGGWorldV021VehicleMotionQA]\n")
        TEXT("Schema=TGG_WORLD_V021_VEHICLE_MOTION_QA_V1\n")
        TEXT("OverallPass=%s\n")
        TEXT("TargetResolved=%s\n")
        TEXT("SampleCount=%d\n")
        TEXT("RequiredSamples=%d\n")
        TEXT("SampleIntervalSeconds=0.25\n")
        TEXT("WheelMotionPass=%s\n")
        TEXT("SuspensionMotionPass=%s\n")
        TEXT("VehicleTranslationPass=%s\n")
        TEXT("WheelYawRangeDegrees=%.3f\n")
        TEXT("SuspensionBodyZRange=%.3f\n")
        TEXT("TravelDistance=%.3f\n")
        TEXT("ProductionAssetMutation=false\n")
        TEXT("InspectProcesses=false\n")
        TEXT("%s"),
        bPass ? TEXT("true") : TEXT("false"),
        bTargetReady ? TEXT("true") : TEXT("false"),
        Times.Num(),
        RequiredSamples,
        bWheelMotion ? TEXT("true") : TEXT("false"),
        bSuspensionMotion ? TEXT("true") : TEXT("false"),
        bVehicleMotion ? TEXT("true") : TEXT("false"),
        WheelRange,
        SuspensionRange,
        TravelDistance,
        *SampleLines);

    FFileHelper::SaveStringToFile(
        Receipt,
        *ReceiptPath,
        FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM);
}
