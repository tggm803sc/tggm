#pragma once
#include "CoreMinimal.h"
#include "Subsystems/WorldSubsystem.h"
#include "TimerManager.h"
#include "TGGFidelityAssetAuditSubsystem.generated.h"

UCLASS()
class TGGWORLDREBOOT_API UTGGFidelityAssetAuditSubsystem : public UWorldSubsystem
{
    GENERATED_BODY()
public:
    virtual void OnWorldBeginPlay(UWorld& InWorld) override;
private:
    FTimerHandle CensusTimer;
    void CollectCensus();
};
