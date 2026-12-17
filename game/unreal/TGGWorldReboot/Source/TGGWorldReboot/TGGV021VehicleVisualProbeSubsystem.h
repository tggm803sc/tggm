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
    virtual void OnWorldBeginPlay(UWorld& InWorld) override;

private:
    FTimerHandle ProbeTimer;
    void CaptureVehicleProof();
};
