#pragma once

#include "CoreMinimal.h"
#include "Subsystems/WorldSubsystem.h"
#include "TimerManager.h"
#include "TGGV021VehicleVisualProbeSubsystem.generated.h"

UCLASS()
class TGGWORLDREBOOT_API UTGGV021VehicleVisualProbeSubsystem : public UWorldSubsystem
{
    GENERATED_BODY()

public:
    // Legacy operator/QA tool: not instantiated by the playable game.
    // Migrate to an isolated, explicitly authorized external runner before re-enabling.
    virtual bool ShouldCreateSubsystem(UObject* Outer) const override { return false; }
    virtual void OnWorldBeginPlay(UWorld& InWorld) override;

private:
    FTimerHandle ProbeTimer;
    void CaptureVehicleProof();
};
