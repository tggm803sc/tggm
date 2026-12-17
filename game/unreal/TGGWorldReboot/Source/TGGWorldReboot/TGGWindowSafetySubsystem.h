#pragma once
#include "CoreMinimal.h"
#include "Subsystems/WorldSubsystem.h"
#include "TimerManager.h"
#include "TGGWindowSafetySubsystem.generated.h"

class APlayerController;

UCLASS()
class TGGWORLDREBOOT_API UTGGWindowSafetySubsystem : public UWorldSubsystem
{
    GENERATED_BODY()
public:
    virtual void OnWorldBeginPlay(UWorld& InWorld) override;
    virtual void Deinitialize() override;
private:
    FTimerHandle SafetyTimer;
    bool bWindowApplied = false;
    bool bMouseReleased = false;
    bool bMouseInitialized = false;
    bool bEscapeDown = false;
    bool bF1Down = false;
    void TickSafety();
    void ReleaseMouse(APlayerController* PC);
};
