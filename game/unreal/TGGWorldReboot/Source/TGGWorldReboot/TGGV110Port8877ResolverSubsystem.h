#pragma once

#include "CoreMinimal.h"
#include "Subsystems/WorldSubsystem.h"
#include "TGGV110Port8877ResolverSubsystem.generated.h"

UCLASS()
class TGGWORLDREBOOT_API UTGGV110Port8877ResolverSubsystem : public UWorldSubsystem
{
    GENERATED_BODY()

public:
    virtual void OnWorldBeginPlay(UWorld& InWorld) override;
    virtual void Deinitialize() override;

private:
    FTimerHandle ResolveTimer;
    int32 Stage = 0;
    uint32 PreviousOwnerPid = 0;
    uint32 StudioPid = 0;
    bool bMatchedReelLab = false;
    bool bOwnerTerminated = false;
    bool bStudioLaunched = false;

    void TickResolve();
    FString Probe8877(int32& OutBytes, bool& bOutHttp200, bool& bOutJson, bool& bOutStudioSchema) const;
    uint32 Find8877ListeningPid() const;
    bool TerminateMatchedOwner(uint32 Pid) const;
    bool LaunchStudioOS(uint32& OutPid) const;
    void WriteReceipt(const FString& State, const FString& ResponsePrefix, int32 ResponseBytes, bool bHttp200, bool bJson, bool bStudioSchema) const;
};
