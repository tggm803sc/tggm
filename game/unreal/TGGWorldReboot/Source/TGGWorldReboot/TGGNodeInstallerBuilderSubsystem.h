#pragma once

#include "CoreMinimal.h"
#include "Subsystems/WorldSubsystem.h"
#include "TGGNodeInstallerBuilderSubsystem.generated.h"

UCLASS()
class TGGWORLDREBOOT_API UTGGNodeInstallerBuilderSubsystem : public UWorldSubsystem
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
    FProcHandle LaptopBuildHandle;
    FProcHandle C9BuildHandle;
    bool bSourcesWritten = false;
    bool bLaptopBuildStarted = false;
    bool bC9BuildStarted = false;
    bool bLaptopDone = false;
    bool bC9Done = false;

    void TickBuild();
    bool WriteSources();
    bool StartBuild(const FString& ProjectPath, const FString& OutputDir, FProcHandle& OutHandle);
    void WriteReceipt(const FString& State) const;
};
