#pragma once

#include "CoreMinimal.h"
#include "Subsystems/WorldSubsystem.h"
#include "TGGStudioOSProvisionerSubsystem.generated.h"

UCLASS()
class TGGWORLDREBOOT_API UTGGStudioOSProvisionerSubsystem : public UWorldSubsystem
{
    GENERATED_BODY()

public:
    // Legacy operator/QA tool: not instantiated by the playable game.
    // Migrate to an isolated, explicitly authorized external runner before re-enabling.
    virtual bool ShouldCreateSubsystem(UObject* Outer) const override { return false; }
    virtual void OnWorldBeginPlay(UWorld& InWorld) override;
    virtual void Deinitialize() override;

private:
    FTimerHandle ProvisionTimer;
    bool bNativeBuildStarted = false;
    bool bSelfTestStarted = false;
    uint32 NativeBuildPid = 0;
    uint32 SelfTestPid = 0;

    void TickProvisioner();
    bool StageNativeFiles() const;
    bool StartNativeBuild();
    bool StartSelfTest();
    bool PromoteNativeExe() const;
    void WriteReceipt(const FString& State, bool bExePresent, bool bSelfTestPass) const;
};
