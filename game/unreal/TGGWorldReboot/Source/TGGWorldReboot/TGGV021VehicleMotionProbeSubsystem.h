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
    // Legacy operator/QA tool: not instantiated by the playable game.
    // Migrate to an isolated, explicitly authorized external runner before re-enabling.
    virtual bool ShouldCreateSubsystem(UObject* Outer) const override { return false; }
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
