#pragma once

#include "CoreMinimal.h"
#include "Subsystems/WorldSubsystem.h"
#include "TimerManager.h"
#include "TGGNativeQAPolicy.h"
#include "TGGV020PlacementSubsystem.generated.h"

UCLASS()
class TGGWORLDREBOOT_API UTGGV020PlacementSubsystem : public UWorldSubsystem
{
    GENERATED_BODY()

public:
    virtual bool ShouldCreateSubsystem(UObject* Outer) const override
    {
        return !TGGNativeQA::IsHouseWalkEnabled() && Super::ShouldCreateSubsystem(Outer);
    }
    virtual void OnWorldBeginPlay(UWorld& InWorld) override;

private:
    bool bPlacementApplied = false;
    int32 LastSpawnedCount = 0;
    FTimerHandle PixelQATimer;

    void SpawnVerifiedLevel01Assets(UWorld& World);
    void WritePlacementReceipt(int32 SpawnedCount, int32 RequestedCount) const;
    void CapturePixelProof();
};
