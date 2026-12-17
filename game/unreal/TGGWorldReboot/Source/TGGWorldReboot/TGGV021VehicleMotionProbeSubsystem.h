#pragma once

#include "CoreMinimal.h"
#include "Subsystems/WorldSubsystem.h"
#include "TimerManager.h"
#include "TGGV021VehicleMotionProbeSubsystem.generated.h"

class ATGGRebootVehicle;
class UStaticMeshComponent;

UCLASS()
class TGGWORLDREBOOT_API UTGGV021VehicleMotionProbeSubsystem : public UWorldSubsystem
{
    GENERATED_BODY()

public:
    virtual void OnWorldBeginPlay(UWorld& InWorld) override;

private:
    FTimerHandle SampleTimer;
    int32 SampleIndex = 0;
    static constexpr int32 RequiredSamples = 8;

    TWeakObjectPtr<ATGGRebootVehicle> TargetVehicle;
    TWeakObjectPtr<UStaticMeshComponent> FrontLeftWheel;
    TWeakObjectPtr<UStaticMeshComponent> Body;

    TArray<double> Times;
    TArray<double> WheelYaw;
    TArray<double> BodyZ;
    TArray<FVector> ActorLocations;

    void SampleMotion();
    void ResolveTarget();
    void FinalizeReceipt();
};
