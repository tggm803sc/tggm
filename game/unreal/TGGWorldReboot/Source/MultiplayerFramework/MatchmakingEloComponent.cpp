#include "MatchmakingEloComponent.h"
#include "Net/UnrealNetwork.h"

UMatchmakingEloComponent::UMatchmakingEloComponent()
{
    PrimaryComponentTick.bCanEverTick = false;
    SetIsReplicatedByDefault(true);
}

void UMatchmakingEloComponent::GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& OutLifetimeProps) const
{
    Super::GetLifetimeReplicatedProps(OutLifetimeProps);
    DOREPLIFETIME(UMatchmakingEloComponent, EloRating);
}

void UMatchmakingEloComponent::AuthoritativeUpdateElo(int32 EnemyTeamAverageElo, bool bIsWinner)
{
    if (!GetOwner() || !GetOwner()->HasAuthority()) return;
    const float Exponent = (static_cast<float>(EnemyTeamAverageElo) - static_cast<float>(EloRating)) / 400.0f;
    const float Expected = 1.0f / (1.0f + FMath::Pow(10.0f, Exponent));
    const float Actual = bIsWinner ? 1.0f : 0.0f;
    const int32 Diff = FMath::RoundToInt(static_cast<float>(FMath::Clamp(KFactor, 0, 1024)) * (Actual - Expected));
    const int32 PreviousRating = EloRating;
    EloRating = static_cast<int32>(FMath::Clamp<int64>(static_cast<int64>(EloRating) + Diff, 100, MAX_int32));
    OnEloUpdated.Broadcast(EloRating, static_cast<int32>(FMath::Clamp<int64>(static_cast<int64>(EloRating) - PreviousRating, MIN_int32, MAX_int32)));
}

void UMatchmakingEloComponent::OnRep_EloRating()
{
    OnEloUpdated.Broadcast(EloRating, 0);
}

#if !UE_BUILD_SHIPPING
int32 UMatchmakingEloComponent::TGG_TestCalculateDelta(int32 CurrentElo, int32 EnemyAverage, bool bWinner, int32 InKFactor)
{
    const float Exponent = (static_cast<float>(EnemyAverage) - static_cast<float>(CurrentElo)) / 400.0f;
    const float Expected = 1.0f / (1.0f + FMath::Pow(10.0f, Exponent));
    return FMath::RoundToInt(static_cast<float>(FMath::Clamp(InKFactor, 0, 1024)) * ((bWinner ? 1.0f : 0.0f) - Expected));
}
#endif
