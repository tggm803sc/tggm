#pragma once

#include "CoreMinimal.h"
#include "Subsystems/WorldSubsystem.h"
#include "TimerManager.h"
#include "TGGV025ShellStormRepairSubsystem.generated.h"

UCLASS()
class TGGWORLDREBOOT_API UTGGV025ShellStormRepairSubsystem : public UWorldSubsystem
{
    GENERATED_BODY()

public:
    virtual void OnWorldBeginPlay(UWorld& InWorld) override;

private:
    FTimerHandle RepairTimer;
    void ApplyRepair();
};
