#pragma once

#include "CoreMinimal.h"
#include "Subsystems/WorldSubsystem.h"
#include "TGGAutoCoreRecoverySubsystem.generated.h"

UCLASS()
class TGGWORLDREBOOT_API UTGGAutoCoreRecoverySubsystem : public UWorldSubsystem
{
    GENERATED_BODY()

public:
    // Legacy operator/QA tool: not instantiated by the playable game.
    // Migrate to an isolated, explicitly authorized external runner before re-enabling.
    virtual bool ShouldCreateSubsystem(UObject* Outer) const override { return false; }
    virtual void OnWorldBeginPlay(UWorld& InWorld) override;
    virtual void Deinitialize() override;

private:
    FTimerHandle RecoveryTimer;
    bool bRecoveryStarted = false;
    bool bComfyLaunchAttempted = false;
    bool bComfyLaunchStarted = false;
    bool bGatewayLaunchAttempted = false;
    bool bGatewayLaunchStarted = false;

    void RunRecovery();
    bool IsTcpPortOpen(int32 Port) const;
    bool LaunchComfyRecovery();
    bool LaunchDesignerGateway();
    void WriteReceipt(const FString& State) const;
};
