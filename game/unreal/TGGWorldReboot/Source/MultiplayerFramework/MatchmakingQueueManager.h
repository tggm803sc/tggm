#pragma once
#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "MatchmakingQueueManager.generated.h"

USTRUCT(BlueprintType)
struct FQueuedPlayerRecord
{
    GENERATED_BODY()
    UPROPERTY() AController* PlayerController = nullptr;
    UPROPERTY() int32 PlayerElo = 1200;
    UPROPERTY() float TimeJoinedQueue = 0.0f;
};

DECLARE_DYNAMIC_MULTICAST_DELEGATE_OneParam(FTGGMatchReadySignature, const TArray<AController*>&, Players);

UCLASS()
class MULTIPLAYERFRAMEWORK_API AMatchmakingQueueManager : public AActor
{
    GENERATED_BODY()
public:
    AMatchmakingQueueManager();
    virtual void Tick(float DeltaTime) override;
    UFUNCTION(BlueprintCallable, BlueprintAuthorityOnly) void AddPlayerToQueue(AController* Player, int32 Elo);
    UFUNCTION(BlueprintCallable, BlueprintAuthorityOnly) void RemovePlayerFromQueue(AController* Player);
    UPROPERTY(BlueprintAssignable) FTGGMatchReadySignature OnMatchReady;

#if !UE_BUILD_SHIPPING
    int32 TGG_TestQueueSize() const { return ActiveQueuePool.Num(); }
    bool TGG_TestContains(AController* Player) const;
#endif

protected:
    UPROPERTY(EditDefaultsOnly) int32 TargetPlayersPerMatch = 4;
    UPROPERTY(EditDefaultsOnly) float EloExpansionRatePerSecond = 5.0f;
    UPROPERTY(EditDefaultsOnly) int32 InitialEloToleranceRange = 100;

private:
    UPROPERTY() TArray<FQueuedPlayerRecord> ActiveQueuePool;
    void EvaluateAndMatchPlayers();
    void LaunchMatchSession(const TArray<AController*>& GroupedPlayers);
};
