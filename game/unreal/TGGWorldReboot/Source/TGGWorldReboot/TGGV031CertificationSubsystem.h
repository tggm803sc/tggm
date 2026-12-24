#pragma once

#include "CoreMinimal.h"
#include "Subsystems/WorldSubsystem.h"
#include "TGGV031CertificationSubsystem.generated.h"

UCLASS()
class TGGWORLDREBOOT_API UTGGV031CertificationSubsystem : public UWorldSubsystem
{
    GENERATED_BODY()

public:
    // Legacy operator/QA tool: not instantiated by the playable game.
    // Migrate to an isolated, explicitly authorized external runner before re-enabling.
    virtual bool ShouldCreateSubsystem(UObject* Outer) const override { return false; }
    virtual void OnWorldBeginPlay(UWorld& InWorld) override;

private:
    int32 WarmupFramesRemaining = 720;
    int32 TargetFrameSamples = 600;
    double LastFrameTime = 0.0;
    TArray<double> FrameDeltaMs;
    int32 OriginalIdleWhenNotForeground = -1;
    bool bBackgroundThrottleAdjusted = false;

    void ConfigureDeterministicFramePacing();
    void RestoreFramePacingEnvironment();
    void RunSerializationAudit();
    void CaptureFrame();
    void FinalizeFramePacing();
    void ScheduleNextFrame();
};
