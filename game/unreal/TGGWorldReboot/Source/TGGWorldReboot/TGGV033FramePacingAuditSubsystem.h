#pragma once

#include "CoreMinimal.h"
#include "Engine/World.h"
#include "Subsystems/WorldSubsystem.h"
#include "TGGV033FramePacingAuditSubsystem.generated.h"

// Passive in-game telemetry, no external processes, no gameplay or save changes.
UCLASS()
class TGGWORLDREBOOT_API UTGGV033FramePacingAuditSubsystem : public UWorldSubsystem
{
    GENERATED_BODY()
public:
    virtual void OnWorldBeginPlay(UWorld& InWorld) override;
    virtual void Deinitialize() override;

private:
    FDelegateHandle TickHandle;
    float ElapsedSeconds = 0.0f;
    float MeasuredSeconds = 0.0f;
    float NextProgressAt = 15.0f;
    bool bEnabled = false;
    bool bFinalized = false;
    TArray<float> FrameTimesMs;
    void OnGameWorldTick(UWorld* InWorld, ELevelTick TickType, float DeltaTime);
    void WriteReceipt(const FString& State, float P50, float P95, float P99,
                      float MaxMs, float AverageMs, int32 Above33, int32 Above50,
                      int32 Above100) const;
};
