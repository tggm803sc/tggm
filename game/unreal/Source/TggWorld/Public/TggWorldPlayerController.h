#pragma once
#include "CoreMinimal.h"
#include "GameFramework/PlayerController.h"
#include "TggWorldPlayerController.generated.h"

class UTggPlayerCreationWidget;

UCLASS()
class TGGWORLD_API ATggWorldPlayerController : public APlayerController
{
    GENERATED_BODY()
protected:
    virtual void BeginPlay() override;
private:
    UFUNCTION()
    void OnPlayerProfileCommitted();
    UPROPERTY()
    UTggPlayerCreationWidget* PlayerCreationWidget;
};
