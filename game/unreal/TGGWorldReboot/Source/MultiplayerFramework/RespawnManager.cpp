#include "RespawnManager.h"
#include "GameFramework/GameModeBase.h"

ARespawnManager::ARespawnManager()
{
    PrimaryActorTick.bCanEverTick = false;
}

void ARespawnManager::RequestPlayerRespawn(AController* DeadPlayerController)
{
    if (!HasAuthority() || !DeadPlayerController) return;
    FTimerHandle Handle;
    FTimerDelegate Delegate;
    Delegate.BindUObject(this,&ARespawnManager::ExecuteDelayedRespawn,DeadPlayerController);
    GetWorld()->GetTimerManager().SetTimer(Handle,Delegate,RespawnDelayDuration,false);
}

void ARespawnManager::ExecuteDelayedRespawn(AController* TargetController)
{
    if (!HasAuthority() || !TargetController || DesignatedSpawnPointsList.Num()==0) return;
    AActor* Spawn = DesignatedSpawnPointsList[FMath::RandRange(0,DesignatedSpawnPointsList.Num()-1)];
    AGameModeBase* GM = GetWorld()->GetAuthGameMode();
    if (Spawn && GM) GM->RestartPlayerAtTransform(TargetController, Spawn->GetActorTransform());
}
