#pragma once

#include "CoreMinimal.h"
#include "Subsystems/WorldSubsystem.h"
#include "TimerManager.h"
#include "TGGV025WorkstationNativePatchSubsystem.generated.h"

UCLASS()
class TGGWORLDREBOOT_API UTGGV025WorkstationNativePatchSubsystem : public UWorldSubsystem
{
    GENERATED_BODY()

public:
    virtual void OnWorldBeginPlay(UWorld& InWorld) override;

private:
    FTimerHandle PatchTimer;
    void ApplyPatch();
};
