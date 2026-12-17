#pragma once
#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "RespawnManager.generated.h"

UCLASS()
class MULTIPLAYERFRAMEWORK_API ARespawnManager : public AActor
{
    GENERATED_BODY()
public:
    ARespawnManager();
    UFUNCTION(BlueprintCallable, BlueprintAuthorityOnly) void RequestPlayerRespawn(AController* DeadPlayerController);
#if !UE_BUILD_SHIPPING
    void TGG_TestSetSpawnPoints(const TArray<AActor*>& Points) { DesignatedSpawnPointsList = Points; }
#endif
protected:
    UPROPERTY(EditAnywhere) float RespawnDelayDuration = 5.0f;
    UPROPERTY(EditInstanceOnly) TArray<AActor*> DesignatedSpawnPointsList;
private:
    void ExecuteDelayedRespawn(AController* TargetController);
};
