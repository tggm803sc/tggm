#pragma once
#include "CoreMinimal.h"
#include "Components/ActorComponent.h"
#include "StatusEffectTracker.generated.h"

UENUM(BlueprintType)
enum class EGameplayModifierType : uint8 { None, DamageOverTime, SpeedModifier, StunControl };

USTRUCT(BlueprintType)
struct FActiveGameplayModifier
{
    GENERATED_BODY()
    UPROPERTY() EGameplayModifierType ModifierType = EGameplayModifierType::None;
    UPROPERTY() float RemainingDuration = 0.0f;
    UPROPERTY() float EffectIntervalTimer = 0.0f;
};

DECLARE_DYNAMIC_MULTICAST_DELEGATE_TwoParams(FOnModifierStateChangedSignature, EGameplayModifierType, Modifier, bool, bIsCurrentlyActive);

UCLASS(ClassGroup=(Custom), meta=(BlueprintSpawnableComponent))
class MULTIPLAYERFRAMEWORK_API UStatusEffectTracker : public UActorComponent
{
    GENERATED_BODY()
public:
    UStatusEffectTracker();
    virtual void TickComponent(float DeltaTime,ELevelTick TickType,FActorComponentTickFunction* ThisTickFunction) override;
    virtual void GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& OutLifetimeProps) const override;
    UFUNCTION(BlueprintCallable, BlueprintAuthorityOnly) void ApplyGameplayModifier(EGameplayModifierType Type,float ActiveDuration);
    UPROPERTY(BlueprintAssignable) FOnModifierStateChangedSignature OnModifierStateChanged;
#if !UE_BUILD_SHIPPING
    bool TGG_TestActive(EGameplayModifierType Type) const;
#endif
protected:
    UPROPERTY(ReplicatedUsing=OnRep_ActiveModifiersBitmask) uint8 ActiveModifiersBitmask=0;
    UFUNCTION() void OnRep_ActiveModifiersBitmask(uint8 OldBitmask);
private:
    TArray<FActiveGameplayModifier> TrackingModifiersList;
    void ExecuteTickApplicationPayload(const FActiveGameplayModifier& Mod);
    void SetBitmaskFlagValue(EGameplayModifierType Mod,bool bEnableState);
};
