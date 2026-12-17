#pragma once

#include "CoreMinimal.h"
#include "Subsystems/WorldSubsystem.h"
#include "TimerManager.h"
#include "TGGV024PBRMasterScanSubsystem.generated.h"

UCLASS()
class TGGWORLDREBOOT_API UTGGV024PBRMasterScanSubsystem : public UWorldSubsystem
{
    GENERATED_BODY()

public:
    virtual void OnWorldBeginPlay(UWorld& InWorld) override;

private:
    FTimerHandle ScanTimer;
    void RunScan();
};
