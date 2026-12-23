#pragma once
#include "CoreMinimal.h"
#include "Subsystems/WorldSubsystem.h"
#include "TimerManager.h"
#include "TGGPlayerWASDReceiptSubsystem.generated.h"

class APawn;

UCLASS()
class TGGWORLDREBOOT_API UTGGPlayerWASDReceiptSubsystem : public UWorldSubsystem
{
    GENERATED_BODY()
public:
    // Legacy operator/QA tool: not instantiated by the playable game.
    // Migrate to an isolated, explicitly authorized external runner before re-enabling.
    virtual bool ShouldCreateSubsystem(UObject* Outer) const override { return false; }
    virtual void OnWorldBeginPlay(UWorld& InWorld) override;
    virtual void Deinitialize() override;
private:
    FTimerHandle AuditTimer;
    TWeakObjectPtr<APawn> LastPawn;
    FVector LastPosition = FVector::ZeroVector;
    bool bPositionAvailable = false;
    bool bLastKeyDown = false;
    int32 SampleCounter = 0;
    int32 PossessedSamples = 0;
    int32 DownSamples[4] = {0, 0, 0, 0}; // W, A, S, D
    int32 MovingWhileDown[4] = {0, 0, 0, 0};
    double MovementDistanceCm = 0.0;
    void SamplePhysicalInput();
    void WriteReceipt(const FString& State) const;
};