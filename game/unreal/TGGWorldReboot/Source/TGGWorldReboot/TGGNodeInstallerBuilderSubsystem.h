#pragma once

#include "CoreMinimal.h"
#include "Subsystems/WorldSubsystem.h"
#include "TGGNodeInstallerBuilderSubsystem.generated.h"

UCLASS()
class TGGWORLDREBOOT_API UTGGNodeInstallerBuilderSubsystem : public UWorldSubsystem
{
    GENERATED_BODY()

public:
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
