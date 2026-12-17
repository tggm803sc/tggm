#pragma once
#include "CoreMinimal.h"
#include "Subsystems/WorldSubsystem.h"
#include "TimerManager.h"
#include "TGGCinematicAtmosphereSubsystem.generated.h"

// Isolated visual-only pass. Does not alter mission, movement or saved state.
UCLASS()
class TGGWORLDREBOOT_API UTGGCinematicAtmosphereSubsystem : public UWorldSubsystem
{
    GENERATED_BODY()
public:
    virtual void OnWorldBeginPlay(UWorld& InWorld) override;
    virtual void Deinitialize() override;
private:
    FTimerHandle CinematicTimer;
    void ActivateCinematicPass();
};