#pragma once

#include "CoreMinimal.h"
#include "Subsystems/WorldSubsystem.h"
#include "TGGStudioOSBootstrapSubsystem.generated.h"

UCLASS()
class TGGWORLDREBOOT_API UTGGStudioOSBootstrapSubsystem : public UWorldSubsystem
{
    GENERATED_BODY()

public:
    virtual void OnWorldBeginPlay(UWorld& InWorld) override;
    virtual void Deinitialize() override;

private:
    FTimerHandle PollTimer;
    FProcHandle BuildHandle;
    bool bBuildStarted = false;
    bool bInstalled = false;

    void TickBootstrap();
    bool WriteBootstrapSources();
    bool StartBuild();
    bool TryInstallBuiltExe();
    void WriteReceipt(const FString& State, bool bExePresent, bool bBuildRunning) const;
};
