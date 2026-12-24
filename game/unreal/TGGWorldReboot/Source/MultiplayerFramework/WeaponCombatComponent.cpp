#include "WeaponCombatComponent.h"
#include "Net/UnrealNetwork.h"
#include "Kismet/GameplayStatics.h"
#include "TGGNetworkAssertions.h"

UWeaponCombatComponent::UWeaponCombatComponent()
{
    PrimaryComponentTick.bCanEverTick = false;
    SetIsReplicatedByDefault(true);
}

void UWeaponCombatComponent::GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& OutLifetimeProps) const
{
    Super::GetLifetimeReplicatedProps(OutLifetimeProps);
    DOREPLIFETIME(UWeaponCombatComponent, AmmoState);
}

void UWeaponCombatComponent::LocalRequestFireWeapon(const FVector& MuzzleLocation, const FVector& AimDirection)
{
    if (!TGGNetAssert::RequireFiniteDirection(AimDirection, TEXT("LocalRequestFireWeapon"))) return;
    Server_VerifyAndProcessHit(MuzzleLocation, AimDirection.GetSafeNormal());
}

void UWeaponCombatComponent::Server_VerifyAndProcessHit_Implementation(
    FVector_NetQuantize MuzzleOrigin,
    FVector_NetQuantizeNormal Direction)
{
    AActor* Owner = GetOwner();
    if (!TGGNetAssert::RequireAuthority(Owner, TEXT("ServerFire"))) return;
    if (AmmoState.CurrentAmmoInMagazine <= 0) return;

    const float Now = GetWorld()->GetTimeSeconds();
    if ((Now - LastServerFireTime) < FireInterval) return;
    if (!TGGNetAssert::RequireRange(Owner->GetActorLocation(), MuzzleOrigin, MaxMuzzleOffset, TEXT("ServerFire"))) return;

    LastServerFireTime = Now;
    --AmmoState.CurrentAmmoInMagazine;
    OnRep_AmmoState();

    const FVector End = FVector(MuzzleOrigin) + FVector(Direction).GetSafeNormal() * MaxValidRange;
    FHitResult Result;
    FCollisionQueryParams Params(SCENE_QUERY_STAT(TGGWeapon), true, Owner);
    if (GetWorld()->LineTraceSingleByChannel(Result, MuzzleOrigin, End, ECC_Visibility, Params))
    {
        if (AActor* Hit = Result.GetActor())
        {
            UGameplayStatics::ApplyDamage(Hit, BaseWeaponDamage, nullptr, Owner, UDamageType::StaticClass());
        }
    }
}

void UWeaponCombatComponent::OnRep_AmmoState()
{
    OnAmmoStateChanged.Broadcast(AmmoState);
}
