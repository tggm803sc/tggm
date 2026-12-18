#pragma once
#include "CoreMinimal.h"
#include "Components/ActorComponent.h"
#include "WeaponCombatComponent.generated.h"

USTRUCT(BlueprintType)
struct FWeaponAmmoState
{
    GENERATED_BODY()
    UPROPERTY(BlueprintReadOnly) int32 CurrentAmmoInMagazine = 30;
    UPROPERTY(BlueprintReadOnly) int32 MaxMagazineCapacity = 30;
    UPROPERTY(BlueprintReadOnly) int32 ReserveAmmoPool = 90;
};

DECLARE_DYNAMIC_MULTICAST_DELEGATE_OneParam(FOnAmmoStateChangedSignature, const FWeaponAmmoState&, NewAmmoState);

UCLASS(ClassGroup=(Custom), meta=(BlueprintSpawnableComponent))
class MULTIPLAYERFRAMEWORK_API UWeaponCombatComponent : public UActorComponent
{
    GENERATED_BODY()
public:
    UWeaponCombatComponent();
    virtual void GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& OutLifetimeProps) const override;
    UFUNCTION(BlueprintCallable) void LocalRequestFireWeapon(const FVector& MuzzleLocation, const FVector& AimDirection);
    UPROPERTY(BlueprintAssignable) FOnAmmoStateChangedSignature OnAmmoStateChanged;
#if !UE_BUILD_SHIPPING
    int32 TGG_TestAmmo() const { return AmmoState.CurrentAmmoInMagazine; }
    float TGG_TestLastServerFireTime() const { return LastServerFireTime; }
#endif

protected:
    UPROPERTY(ReplicatedUsing=OnRep_AmmoState) FWeaponAmmoState AmmoState;
    UPROPERTY(EditDefaultsOnly) float BaseWeaponDamage = 35.0f;
    UPROPERTY(EditDefaultsOnly) float MaxValidRange = 5000.0f;
    UPROPERTY(EditDefaultsOnly) float MaxMuzzleOffset = 250.0f;
    UPROPERTY(EditDefaultsOnly) float FireInterval = 0.12f;
    UFUNCTION() void OnRep_AmmoState();

private:
    float LastServerFireTime = -1000.0f;
    UFUNCTION(Server, Reliable) void Server_VerifyAndProcessHit(FVector_NetQuantize MuzzleOrigin, FVector_NetQuantizeNormal Direction);
};
