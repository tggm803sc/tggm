#pragma once

#include "CoreMinimal.h"
#include "Subsystems/WorldSubsystem.h"
#include "TGGStudioOSProvisionerSubsystem.generated.h"

UCLASS()
class TGGWORLDREBOOT_API UTGGStudioOSProvisionerSubsystem : public UWorldSubsystem
{
    GENERATED_BODY()

public:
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
