#pragma once
#include "CoreMinimal.h"
#include "Components/ActorComponent.h"
#include "ScoreboardTracker.generated.h"

USTRUCT(BlueprintType)
struct FTeamScoreState
{
    GENERATED_BODY()
    UPROPERTY(BlueprintReadOnly) int32 TeamID = 0;
    UPROPERTY(BlueprintReadOnly) int32 TotalKills = 0;
    UPROPERTY(BlueprintReadOnly) int32 TotalDeaths = 0;
    UPROPERTY(BlueprintReadOnly) int32 ObjectivePoints = 0;
};

DECLARE_DYNAMIC_MULTICAST_DELEGATE_OneParam(FOnScoreboardSynchronizedSignature, const TArray<FTeamScoreState>&, UpdatedScores);

UCLASS(ClassGroup=(Custom), meta=(BlueprintSpawnableComponent))
class MULTIPLAYERFRAMEWORK_API UScoreboardTracker : public UActorComponent
{
    GENERATED_BODY()
public:
    UScoreboardTracker();
    virtual void GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& OutLifetimeProps) const override;
    UFUNCTION(BlueprintCallable, BlueprintAuthorityOnly) void RegisterMatchElimination(int32 AttackingTeamID, int32 DefendingTeamID);
    UFUNCTION(BlueprintCallable, BlueprintAuthorityOnly) void RegisterObjectiveSecure(int32 TeamID, int32 PointValue);
    UPROPERTY(BlueprintAssignable) FOnScoreboardSynchronizedSignature OnScoreboardSynchronized;
#if !UE_BUILD_SHIPPING
    bool TGG_TestGetTeam(int32 TeamID, FTeamScoreState& OutState) const;
#endif
protected:
    UPROPERTY(ReplicatedUsing=OnRep_TeamScoresList) TArray<FTeamScoreState> TeamScoresList;
    UFUNCTION() void OnRep_TeamScoresList();
};
