#pragma once

#include "CoreMinimal.h"
#include "Subsystems/WorldSubsystem.h"
#include "TGGV110EnvironmentProbeSubsystem.generated.h"

UCLASS()
class TGGWORLDREBOOT_API UTGGV110EnvironmentProbeSubsystem : public UWorldSubsystem
{
    GENERATED_BODY()

public:
    virtual void OnWorldBeginPlay(UWorld& InWorld) override;

private:
    void RunProbe();
};
