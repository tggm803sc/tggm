#pragma once
#include "CoreMinimal.h"
#include "Subsystems/WorldSubsystem.h"
#include "TimerManager.h"
#include "TGGAutoVisualMissionSubsystem.generated.h"

UCLASS()
class TGGWORLDREBOOT_API UTGGAutoVisualMissionSubsystem : public UWorldSubsystem
{
    GENERATED_BODY()
public:
    // Legacy operator/QA tool: not instantiated by the playable game.
    // Migrate to an isolated, explicitly authorized external runner before re-enabling.
    virtual bool ShouldCreateSubsystem(UObject* Outer) const override { return false; }
    virtual void OnWorldBeginPlay(UWorld& InWorld) override;
    virtual void Deinitialize() override;

private:
    FTimerHandle VerificationTimer;
    FVector SpawnOrigin = FVector::ZeroVector;
    TArray<FVector> Waypoints;
    int32 MissionStage = 0;
    int32 TickCount = 0;
    bool bSceneInitialized = false;
    bool bPreviousInteractPressed = false;
    bool bSavedStateRoundTrip = false;
    bool bLoadedPriorSave = false;

    void TickAuto();
    void InitializeScene(class APawn* PlayerPawn);
    void SpawnBeacon(const FVector& At, const FLinearColor& LightColor);
    void SaveAndVerify(class APawn* PlayerPawn);
    void WriteReceipt(const TCHAR* EventLabel) const;
};