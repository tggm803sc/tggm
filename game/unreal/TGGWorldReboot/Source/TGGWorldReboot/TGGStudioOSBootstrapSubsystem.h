#pragma once

#include "CoreMinimal.h"
#include "Subsystems/WorldSubsystem.h"
#include "TGGStudioOSBootstrapSubsystem.generated.h"

UCLASS()
class TGGWORLDREBOOT_API UTGGStudioOSBootstrapSubsystem : public UWorldSubsystem
{
    GENERATED_BODY()

public:
    // Legacy operator/QA tool: not instantiated by the playable game.
    // Migrate to an isolated, explicitly authorized external runner before re-enabling.
    virtual bool ShouldCreateSubsystem(UObject* Outer) const override { return false; }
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
