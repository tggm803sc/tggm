#pragma once

#include "CoreMinimal.h"
#include "Subsystems/WorldSubsystem.h"
#include "TimerManager.h"
#include "TGGV025PopupForensicSubsystem.generated.h"

UCLASS()
class TGGWORLDREBOOT_API UTGGV025PopupForensicSubsystem : public UWorldSubsystem
{
    GENERATED_BODY()

public:
    virtual void OnWorldBeginPlay(UWorld& InWorld) override;

private:
    FTimerHandle SampleTimer;
    int32 SampleCount = 0;
    int32 PeakConcurrentPowerShell = 0;
    int32 UniquePowerShellCount = 0;
    int32 UniquePwshCount = 0;
    TSet<FString> SeenProcessKeys;
    TSet<FString> SeenWindowKeys;
    FString ProcessEvidence;
    FString WindowEvidence;

    void Sample();
    void Finalize();
};
