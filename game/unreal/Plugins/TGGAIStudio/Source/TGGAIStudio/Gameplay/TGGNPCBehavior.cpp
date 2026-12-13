#include "TGGNPCBehavior.h"
#include "AI/Navigation/NavigationSystem.h"
#include "Kismet/KismetMathLibrary.h"
#include "GameFramework/Pawn.h"

TTGGNPCBehavior::TTGGNPCBehavior()
    : Timer(0.0f)
{
}

void TTGGNPCBehavior::Possess(APawn* Pawn)
{
    Super::Possess(Pawn);
    CurrentBehavior = TEXT("Idle");
    Timer = 0.0f;
}

void TTGGNPCBehavior::Unpossess()
{
    Super::Unpossess();
}

void TTGGNPCBehavior::SetBehaviorType(const FString& BehaviorType)
{
    CurrentBehavior = BehaviorType;
    UE_LOG(LogTemp, Log, TEXT("NPC behavior set to: %s"), *BehaviorType);
}

FString TTGGNPCBehavior::GetCurrentBehavior() const
{
    return CurrentBehavior;
}

void TTGGNPCBehavior::Update(float DeltaSeconds)
{
    Timer += DeltaSeconds;
    APawn* Pawn = GetPawn();
    if (!Pawn) return;

    // Simple AI logic based on behavior type
    if (CurrentBehavior == TEXT("Wander"))
    {
        // Wander randomly
        if (Timer > 2.0f)
        {
            FNavigationSystem::GetCurrent<UNavigationSystemV1>(GetWorld())->
                GetRandomPointInNavigableRadius(Pawn->GetActorLocation(), 500.0f, nullptr, nullptr);
            Timer = 0.0f;
        }
    }
    else if (CurrentBehavior == TEXT("Chase"))
    {
        // Chase player or target
        // Would use perception system in full implementation
    }
    else if (CurrentBehavior == TEXT("Flee"))
    {
        // Flee from threat
    }
    // Idle stays idle
}

FString TTGGNPCBehavior::RequestAction(const FString& Action)
{
    // Process AI action request
    return FString::Printf(TEXT("Action '%s' processed"), *Action);
}

void TTGGNPCBehavior::SetDestination(const FVector& Dest)
{
    // Set navigation destination
    UNavigationSystemV1* NavSys = UNavigationSystem::GetCurrent(GetWorld());
    if (NavSys)
    {
        NavSys->SimpleMoveToLocation(this, Dest);
    }
}

void TTGGNPCBehavior::AddPatrolPoint(const FVector& Point)
{
    PatrolPoints.Add(Point);
}

TArray<FVector> TTGGNPCBehavior::GetPatrolPoints() const
{
    return PatrolPoints;
}