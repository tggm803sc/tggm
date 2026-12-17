#pragma once

#include "CoreMinimal.h"
#include "GameFramework/SaveGame.h"
#include "TGGRebootSaveGame.generated.h"

UCLASS()
class TGGWORLDREBOOT_API UTGGRebootSaveGame : public USaveGame
{
    GENERATED_BODY()

public:
    UPROPERTY(VisibleAnywhere)
    int32 CoresCollected = 0;

    UPROPERTY(VisibleAnywhere)
    int32 Cash = 0;

    UPROPERTY(VisibleAnywhere)
    int32 XP = 0;

    UPROPERTY(VisibleAnywhere)
    FVector LastPlayerLocation = FVector::ZeroVector;

    UPROPERTY(VisibleAnywhere)
    bool bCampaignComplete = false;
};
