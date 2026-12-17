#pragma once

#include "CoreMinimal.h"
#include "GameFramework/GameStateBase.h"
#include "TGGRuntimeTestState.generated.h"

UCLASS()
class MULTIPLAYERFRAMEWORK_API ATGGRuntimeTestState : public AGameStateBase
{
    GENERATED_BODY()

public:
    ATGGRuntimeTestState();
    virtual void GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& OutLifetimeProps) const override;

    UPROPERTY(ReplicatedUsing=OnRep_ReplicationProbe)
    int32 ReplicationProbe = 0;

    UFUNCTION()
    void OnRep_ReplicationProbe();

    void SetReplicationProbe(int32 Value);
};
