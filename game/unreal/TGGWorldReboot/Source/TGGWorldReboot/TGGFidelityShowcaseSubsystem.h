#pragma once

#include "CoreMinimal.h"
#include "Subsystems/WorldSubsystem.h"
#include "TimerManager.h"
#include "TGGNativeQAPolicy.h"
#include "TGGFidelityShowcaseSubsystem.generated.h"

// Additive reference-asset presentation only. Never touches live saves or mission state.
UCLASS()
class TGGWORLDREBOOT_API UTGGFidelityShowcaseSubsystem : public UWorldSubsystem
{
    GENERATED_BODY()
public:
    virtual bool ShouldCreateSubsystem(UObject* Outer) const override
    {
        return !TGGNativeQA::IsHouseWalkEnabled() && Super::ShouldCreateSubsystem(Outer);
    }
    virtual void OnWorldBeginPlay(UWorld& InWorld) override;
    virtual void Deinitialize() override;
private:
    FTimerHandle StageTimer;
    int32 Attempts = 0;
    bool bFinished = false;
    void StageExistingAssets();
};