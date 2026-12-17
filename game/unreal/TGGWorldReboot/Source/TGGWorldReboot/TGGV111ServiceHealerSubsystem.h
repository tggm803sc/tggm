#pragma once

#include "CoreMinimal.h"
#include "Subsystems/WorldSubsystem.h"
#include "TGGV111ServiceHealerSubsystem.generated.h"

UCLASS()
class TGGWORLDREBOOT_API UTGGV111ServiceHealerSubsystem : public UWorldSubsystem
{
    GENERATED_BODY()

public:
    virtual void OnWorldBeginPlay(UWorld& InWorld) override;
    virtual void Deinitialize() override;

private:
    FTimerHandle HealTimer;
    bool bReelLabLaunchAttempted = false;
    bool bStudioLaunchAttempted = false;
    uint32 ReelLabPid = 0;
    uint32 StudioPid = 0;

    void TickHeal();
    bool IsPortOpen(int32 Port) const;
    bool LaunchHidden(const FString& ExePath, const FString& WorkingDir, uint32& OutPid) const;
    void WriteReceipt(bool b8877Open, bool b8878Open) const;
};
