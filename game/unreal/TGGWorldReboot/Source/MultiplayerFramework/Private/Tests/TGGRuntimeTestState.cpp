#include "Tests/TGGRuntimeTestState.h"
#include "Net/UnrealNetwork.h"

ATGGRuntimeTestState::ATGGRuntimeTestState()
{
    bReplicates = true;
}

void ATGGRuntimeTestState::GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& OutLifetimeProps) const
{
    Super::GetLifetimeReplicatedProps(OutLifetimeProps);
    DOREPLIFETIME(ATGGRuntimeTestState, ReplicationProbe);
}

void ATGGRuntimeTestState::SetReplicationProbe(int32 Value)
{
    if (!HasAuthority()) return;
    ReplicationProbe = Value;
    ForceNetUpdate();
}

void ATGGRuntimeTestState::OnRep_ReplicationProbe()
{
    UE_LOG(LogTemp, Display, TEXT("TGG_REPLICATION_RECEIVED"));
}
