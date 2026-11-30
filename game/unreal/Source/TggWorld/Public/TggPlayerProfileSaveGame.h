#pragma once
#include "CoreMinimal.h"
#include "GameFramework/SaveGame.h"
#include "TggPlayerProfileSaveGame.generated.h"

UCLASS()
class TGGWORLD_API UTggPlayerProfileSaveGame : public USaveGame
{
    GENERATED_BODY()
public:
    UPROPERTY(VisibleAnywhere, BlueprintReadWrite, Category="TGG|Career")
    FString PlayerName = TEXT("The Getta");
    UPROPERTY(VisibleAnywhere, BlueprintReadWrite, Category="TGG|Career")
    FString Career = TEXT("artist");
    UPROPERTY(VisibleAnywhere, BlueprintReadWrite, Category="TGG|Career")
    FString Background = TEXT("independent");
    UPROPERTY(VisibleAnywhere, BlueprintReadWrite, Category="TGG|Career")
    FString AvatarStyle = TEXT("streetwear");
};
