#pragma once

#include "CoreMinimal.h"
#include "Subsystems/WorldSubsystem.h"
#include "TGGV031GameModeAuditSubsystem.generated.h"

UCLASS()
class TGGWORLDREBOOT_API UTGGV031GameModeAuditSubsystem : public UWorldSubsystem
{
    GENERATED_BODY()

public:
    virtual void OnWorldBeginPlay(UWorld& InWorld) override;
};
