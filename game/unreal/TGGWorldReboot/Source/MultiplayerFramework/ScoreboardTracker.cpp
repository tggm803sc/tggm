#include "ScoreboardTracker.h"
#include "Net/UnrealNetwork.h"

UScoreboardTracker::UScoreboardTracker()
{
    PrimaryComponentTick.bCanEverTick = false;
    SetIsReplicatedByDefault(true);
}

void UScoreboardTracker::GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& OutLifetimeProps) const
{
    Super::GetLifetimeReplicatedProps(OutLifetimeProps);
    DOREPLIFETIME(UScoreboardTracker, TeamScoresList);
}

void UScoreboardTracker::RegisterMatchElimination(int32 AttackingTeamID, int32 DefendingTeamID)
{
    if (!GetOwner() || !GetOwner()->HasAuthority()) return;
    auto FindOrAdd=[this](int32 ID)->FTeamScoreState&
    {
        for (FTeamScoreState& S : TeamScoresList) if (S.TeamID==ID) return S;
        FTeamScoreState& N=TeamScoresList.AddDefaulted_GetRef(); N.TeamID=ID; return N;
    };
    FTeamScoreState& Attacker = FindOrAdd(AttackingTeamID);
    Attacker.TotalKills = static_cast<int32>(FMath::Clamp<int64>(static_cast<int64>(Attacker.TotalKills) + 1, 0, MAX_int32));
    FTeamScoreState& Defender = FindOrAdd(DefendingTeamID);
    Defender.TotalDeaths = static_cast<int32>(FMath::Clamp<int64>(static_cast<int64>(Defender.TotalDeaths) + 1, 0, MAX_int32));
    OnRep_TeamScoresList();
}

void UScoreboardTracker::RegisterObjectiveSecure(int32 TeamID, int32 PointValue)
{
    if (!GetOwner() || !GetOwner()->HasAuthority() || PointValue <= 0) return;
    for (FTeamScoreState& S : TeamScoresList)
    {
        if (S.TeamID==TeamID) { S.ObjectivePoints = static_cast<int32>(FMath::Clamp<int64>(static_cast<int64>(S.ObjectivePoints) + PointValue, 0, MAX_int32)); OnRep_TeamScoresList(); return; }
    }
    FTeamScoreState& N=TeamScoresList.AddDefaulted_GetRef();
    N.TeamID=TeamID; N.ObjectivePoints=PointValue;
    OnRep_TeamScoresList();
}

void UScoreboardTracker::OnRep_TeamScoresList()
{
    OnScoreboardSynchronized.Broadcast(TeamScoresList);
}

#if !UE_BUILD_SHIPPING
bool UScoreboardTracker::TGG_TestGetTeam(int32 TeamID, FTeamScoreState& OutState) const
{
    for (const FTeamScoreState& S : TeamScoresList)
        if (S.TeamID==TeamID) { OutState=S; return true; }
    return false;
}
#endif
