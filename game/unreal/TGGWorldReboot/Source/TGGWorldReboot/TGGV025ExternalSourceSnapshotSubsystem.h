#pragma once

#include "CoreMinimal.h"
#include "Subsystems/WorldSubsystem.h"
#include "TimerManager.h"
#include "TGGV025ExternalSourceSnapshotSubsystem.generated.h"

UCLASS()
class TGGWORLDREBOOT_API UTGGV025ExternalSourceSnapshotSubsystem : public UWorldSubsystem
{
    GENERATED_BODY()

public:
    virtual void OnWorldBeginPlay(UWorld& InWorld) override;

private:
    FTimerHandle SnapshotTimer;
    void CaptureSnapshot();
};
