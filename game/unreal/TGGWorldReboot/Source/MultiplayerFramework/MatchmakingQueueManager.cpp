#include "MatchmakingQueueManager.h"

AMatchmakingQueueManager::AMatchmakingQueueManager()
{
    PrimaryActorTick.bCanEverTick = true;
    PrimaryActorTick.TickInterval = 2.0f;
}

void AMatchmakingQueueManager::Tick(float DeltaTime)
{
    Super::Tick(DeltaTime);
    if (HasAuthority()) EvaluateAndMatchPlayers();
}

void AMatchmakingQueueManager::AddPlayerToQueue(AController* Player, int32 Elo)
{
    if (!HasAuthority() || !Player) return;
    for (const FQueuedPlayerRecord& Rec : ActiveQueuePool)
        if (Rec.PlayerController == Player) return;

    FQueuedPlayerRecord Rec;
    Rec.PlayerController = Player;
    Rec.PlayerElo = FMath::Max(100, Elo);
    Rec.TimeJoinedQueue = GetWorld()->GetTimeSeconds();
    ActiveQueuePool.Add(Rec);
}

void AMatchmakingQueueManager::RemovePlayerFromQueue(AController* Player)
{
    if (!HasAuthority() || !Player) return;
    ActiveQueuePool.RemoveAll([Player](const FQueuedPlayerRecord& R){ return R.PlayerController == Player; });
}

void AMatchmakingQueueManager::EvaluateAndMatchPlayers()
{
    if (ActiveQueuePool.Num() < TargetPlayersPerMatch) return;
    ActiveQueuePool.Sort([](const FQueuedPlayerRecord& A,const FQueuedPlayerRecord& B){ return A.TimeJoinedQueue < B.TimeJoinedQueue; });

    const FQueuedPlayerRecord Seed = ActiveQueuePool[0];
    TArray<AController*> Group;
    Group.Add(Seed.PlayerController);

    const int32 Limit = InitialEloToleranceRange +
        FMath::RoundToInt((GetWorld()->GetTimeSeconds() - Seed.TimeJoinedQueue) * EloExpansionRatePerSecond);

    for (int32 i=1;i<ActiveQueuePool.Num() && Group.Num()<TargetPlayersPerMatch;++i)
        if (ActiveQueuePool[i].PlayerController &&
            FMath::Abs(ActiveQueuePool[i].PlayerElo - Seed.PlayerElo) <= Limit)
            Group.Add(ActiveQueuePool[i].PlayerController);

    if (Group.Num() == TargetPlayersPerMatch)
    {
        for (AController* Controller : Group) RemovePlayerFromQueue(Controller);
        LaunchMatchSession(Group);
    }
}

void AMatchmakingQueueManager::LaunchMatchSession(const TArray<AController*>& GroupedPlayers)
{
    OnMatchReady.Broadcast(GroupedPlayers);
}

#if !UE_BUILD_SHIPPING
bool AMatchmakingQueueManager::TGG_TestContains(AController* Player) const
{
    for (const FQueuedPlayerRecord& Rec : ActiveQueuePool)
        if (Rec.PlayerController == Player) return true;
    return false;
}
#endif
