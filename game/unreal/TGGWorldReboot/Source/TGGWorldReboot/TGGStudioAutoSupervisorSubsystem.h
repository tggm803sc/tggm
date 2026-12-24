#pragma once

#include "CoreMinimal.h"
#include "Subsystems/WorldSubsystem.h"
#include "TGGStudioAutoSupervisorSubsystem.generated.h"

UCLASS()
class TGGWORLDREBOOT_API UTGGStudioAutoSupervisorSubsystem : public UWorldSubsystem
{
    GENERATED_BODY()

public:
    // Legacy operator/QA tool: not instantiated by the playable game.
    // Migrate to an isolated, explicitly authorized external runner before re-enabling.
    virtual bool ShouldCreateSubsystem(UObject* Outer) const override { return false; }
    virtual void OnWorldBeginPlay(UWorld& InWorld) override;
    virtual void Deinitialize() override;

private:
    FTimerHandle SupervisorTimer;
    double LastStudioLaunchAttemptSeconds = -1000.0;
    double LastComfyLaunchAttemptSeconds = -1000.0;
    double LastGatewayLaunchAttemptSeconds = -1000.0;

    bool bComfyLaunchAttempted = false;
    bool bComfyLaunchStarted = false;
    uint32 LastComfyLaunchPid = 0;
    FString LastComfyLaunchMode = TEXT("NONE");

    bool bGatewayLaunchAttempted = false;
    bool bGatewayLaunchStarted = false;
    uint32 LastGatewayLaunchPid = 0;

    void TickSupervisor();
    bool IsTcpPortOpen(const FString& Host, int32 Port) const;
    bool IsStudioEndpointHealthy() const;
    bool TryLaunchStudioOS(uint32& OutPid, FString& OutLaunchMode) const;
    bool TryLaunchComfyUI(uint32& OutPid, FString& OutLaunchMode) const;
    bool TryLaunchDesignerGateway(uint32& OutPid) const;
    void RunCoreServiceRecovery();
    void WriteCoreRecoveryReceipt() const;

    void WriteReceipt(
        bool bStudioExePresent,
        bool bStudioManagedDllPresent,
        bool bPort8878Open,
        bool bStudioEndpointHealthy,
        bool bPort8796Open,
        bool bLaunchAttempted,
        bool bLaunchSucceeded,
        uint32 LaunchPid,
        const FString& LaunchMode) const;
};
