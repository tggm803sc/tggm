#pragma once

#include "CoreMinimal.h"
#include "GameFramework/GameModeBase.h"
#include "TGGRuntimeTestGameMode.generated.h"

UCLASS()
class MULTIPLAYERFRAMEWORK_API ATGGRuntimeTestGameMode : public AGameModeBase
{
    GENERATED_BODY()

public:
    ATGGRuntimeTestGameMode();
    virtual void BeginPlay() override;
    virtual void PostLogin(APlayerController* NewPlayer) override;

private:
    int32 ConnectedClients = 0;
    bool bSmokeStarted = false;

    void TryStartSmoke();
    void RunReplicationProbe();
    void RunGameplayAssertions();
    void FinishSmoke();
};
