#pragma once
#include "CoreMinimal.h"
#include "GameFramework/GameModeBase.h"
#include "TggWorldGameMode.generated.h"
UCLASS()
class TGGWORLD_API ATggWorldGameMode : public AGameModeBase
{
    GENERATED_BODY()
public:
    ATggWorldGameMode();
protected:
    virtual void InitGame(const FString& MapName, const FString& Options, FString& ErrorMessage) override;
};
