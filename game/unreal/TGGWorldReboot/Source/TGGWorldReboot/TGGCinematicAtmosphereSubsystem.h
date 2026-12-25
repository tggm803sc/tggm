#pragma once
#include "CoreMinimal.h"
#include "Subsystems/WorldSubsystem.h"
#include "TimerManager.h"
#include "TGGNativeQAPolicy.h"
#include "TGGCinematicAtmosphereSubsystem.generated.h"

// Isolated visual-only pass. Does not alter mission, movement or saved state.
UCLASS()
class TGGWORLDREBOOT_API UTGGCinematicAtmosphereSubsystem : public UWorldSubsystem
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
    FTimerHandle CinematicTimer;
    void ActivateCinematicPass();
};