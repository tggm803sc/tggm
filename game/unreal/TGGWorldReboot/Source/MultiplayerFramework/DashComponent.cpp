#include "DashComponent.h"
#include "GameFramework/Character.h"
#include "GameFramework/CharacterMovementComponent.h"
#include "Net/UnrealNetwork.h"
#include "TGGNetworkAssertions.h"

UDashComponent::UDashComponent()
{
    PrimaryComponentTick.bCanEverTick = false;
    SetIsReplicatedByDefault(true);
}

void UDashComponent::BeginPlay()
{
    Super::BeginPlay();
    OwningCharacter = Cast<ACharacter>(GetOwner());
}

void UDashComponent::GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& OutLifetimeProps) const
{
    Super::GetLifetimeReplicatedProps(OutLifetimeProps);
    DOREPLIFETIME(UDashComponent, bIsInvulnerable);
}

void UDashComponent::InitiateDodge(const FVector& ChosenDirection)
{
    if (!OwningCharacter || !TGGNetAssert::RequireFiniteDirection(ChosenDirection, TEXT("InitiateDodge"))) return;
    Server_RequestDodge(ChosenDirection.GetSafeNormal());
}

bool UDashComponent::CanServerDash(const FVector& Direction) const
{
    if (!OwningCharacter || !OwningCharacter->HasAuthority() || Direction.IsNearlyZero()) return false;
    const float Now = GetWorld()->GetTimeSeconds();
    return (Now - LastServerDashTime) >= DashCooldownDuration;
}

void UDashComponent::Server_RequestDodge_Implementation(FVector_NetQuantizeNormal Direction)
{
    if (!CanServerDash(Direction)) return;
    LastServerDashTime = GetWorld()->GetTimeSeconds();
    ExecuteServerDash(Direction);
    bIsInvulnerable = true;
    GetWorld()->GetTimerManager().SetTimer(
        InvulnerabilityTimerHandle, this, &UDashComponent::TerminateInvulnerability,
        InvulnerabilityDuration, false);
}

void UDashComponent::ExecuteServerDash(const FVector& Direction)
{
    FVector Horizontal = Direction.GetSafeNormal();
    Horizontal.Z = 0.0f;
    if (OwningCharacter && OwningCharacter->GetCharacterMovement())
    {
        OwningCharacter->LaunchCharacter(Horizontal * DashImpulseForce, true, true);
    }
}

void UDashComponent::TerminateInvulnerability()
{
    bIsInvulnerable = false;
}
