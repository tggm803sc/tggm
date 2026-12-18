#pragma once
#include "CoreMinimal.h"
#include "Components/ActorComponent.h"
#include "MatchmakingEloComponent.generated.h"

DECLARE_DYNAMIC_MULTICAST_DELEGATE_TwoParams(FOnPlayerEloUpdatedSignature, int32, NewEloRating, int32, PointsChanged);

UCLASS(ClassGroup=(Custom), meta=(BlueprintSpawnableComponent))
class MULTIPLAYERFRAMEWORK_API UMatchmakingEloComponent : public UActorComponent
{
    GENERATED_BODY()
public:
    UMatchmakingEloComponent();
    virtual void GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& OutLifetimeProps) const override;
    UFUNCTION(BlueprintCallable, BlueprintAuthorityOnly)
    void AuthoritativeUpdateElo(int32 EnemyTeamAverageElo, bool bIsWinner);
    UPROPERTY(BlueprintAssignable) FOnPlayerEloUpdatedSignature OnEloUpdated;
#if !UE_BUILD_SHIPPING
    int32 TGG_TestElo() const { return EloRating; }
    static int32 TGG_TestCalculateDelta(int32 CurrentElo, int32 EnemyAverage, bool bWinner, int32 InKFactor);
#endif
protected:
    UPROPERTY(ReplicatedUsing=OnRep_EloRating, BlueprintReadOnly) int32 EloRating = 1200;
    UPROPERTY(EditDefaultsOnly) int32 KFactor = 32;
    UFUNCTION() void OnRep_EloRating();
};
