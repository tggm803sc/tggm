#pragma once

#include "CoreMinimal.h"
#include "Subsystems/WorldSubsystem.h"
#include "TGGV024MaterialProbeSubsystem.generated.h"

UCLASS()
class TGGWORLDREBOOT_API UTGGV024MaterialProbeSubsystem : public UWorldSubsystem
{
    GENERATED_BODY()

public:
    virtual void OnWorldBeginPlay(UWorld& InWorld) override;

private:
    void WriteProbe();
};
