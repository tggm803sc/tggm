#pragma once

#include "CoreMinimal.h"
#include "Subsystems/WorldSubsystem.h"
#include "TimerManager.h"
#include "TGGV026AutomationSourceAuditSubsystem.generated.h"

UCLASS()
class TGGWORLDREBOOT_API UTGGV026AutomationSourceAuditSubsystem : public UWorldSubsystem
{
    GENERATED_BODY()

public:
    virtual void OnWorldBeginPlay(UWorld& InWorld) override;

private:
    FTimerHandle AuditTimer;
    void RunAudit();
};
