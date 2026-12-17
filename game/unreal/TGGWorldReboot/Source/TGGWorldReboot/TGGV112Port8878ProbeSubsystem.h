#pragma once

#include "CoreMinimal.h"
#include "Subsystems/WorldSubsystem.h"
#include "TGGV112Port8878ProbeSubsystem.generated.h"

UCLASS()
class TGGWORLDREBOOT_API UTGGV112Port8878ProbeSubsystem : public UWorldSubsystem
{
    GENERATED_BODY()

public:
    virtual void OnWorldBeginPlay(UWorld& InWorld) override;

private:
    void RunProbe();
};
