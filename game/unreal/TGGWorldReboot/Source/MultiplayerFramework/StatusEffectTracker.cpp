#include "StatusEffectTracker.h"
#include "Net/UnrealNetwork.h"
#include "Kismet/GameplayStatics.h"

UStatusEffectTracker::UStatusEffectTracker()
{
    PrimaryComponentTick.bCanEverTick=true;
    PrimaryComponentTick.bStartWithTickEnabled=false;
    SetIsReplicatedByDefault(true);
}

void UStatusEffectTracker::GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& OutLifetimeProps) const
{
    Super::GetLifetimeReplicatedProps(OutLifetimeProps);
    DOREPLIFETIME(UStatusEffectTracker,ActiveModifiersBitmask);
}

void UStatusEffectTracker::ApplyGameplayModifier(EGameplayModifierType Type,float ActiveDuration)
{
    if (!GetOwner() || !GetOwner()->HasAuthority() || Type==EGameplayModifierType::None || ActiveDuration<=0.0f) return;
    for (FActiveGameplayModifier& Mod:TrackingModifiersList)
    {
        if (Mod.ModifierType==Type) { Mod.RemainingDuration=FMath::Max(Mod.RemainingDuration,ActiveDuration); return; }
    }
    FActiveGameplayModifier& NewMod=TrackingModifiersList.AddDefaulted_GetRef();
    NewMod.ModifierType=Type; NewMod.RemainingDuration=ActiveDuration;
    SetBitmaskFlagValue(Type,true);
    SetComponentTickEnabled(true);
}

void UStatusEffectTracker::TickComponent(float DeltaTime,ELevelTick TickType,FActorComponentTickFunction* ThisTickFunction)
{
    Super::TickComponent(DeltaTime,TickType,ThisTickFunction);
    if (!GetOwner() || !GetOwner()->HasAuthority()) return;
    for (int32 i=TrackingModifiersList.Num()-1;i>=0;--i)
    {
        auto& Mod=TrackingModifiersList[i];
        Mod.RemainingDuration-=DeltaTime;
        Mod.EffectIntervalTimer+=DeltaTime;
        if (Mod.EffectIntervalTimer>=1.0f) { ExecuteTickApplicationPayload(Mod); Mod.EffectIntervalTimer=0.0f; }
        if (Mod.RemainingDuration<=0.0f)
        {
            const auto Type=Mod.ModifierType;
            TrackingModifiersList.RemoveAt(i);
            SetBitmaskFlagValue(Type,false);
        }
    }
    if (TrackingModifiersList.Num()==0) SetComponentTickEnabled(false);
}

void UStatusEffectTracker::ExecuteTickApplicationPayload(const FActiveGameplayModifier& Mod)
{
    if (Mod.ModifierType==EGameplayModifierType::DamageOverTime)
        UGameplayStatics::ApplyDamage(GetOwner(),5.0f,nullptr,GetOwner(),UDamageType::StaticClass());
}

void UStatusEffectTracker::SetBitmaskFlagValue(EGameplayModifierType Mod,bool bEnableState)
{
    const uint8 Index=static_cast<uint8>(Mod);
    if (Index>=8) return;
    const uint8 Mask=static_cast<uint8>(1u<<Index);
    const uint8 Old=ActiveModifiersBitmask;
    if (bEnableState) ActiveModifiersBitmask|=Mask; else ActiveModifiersBitmask&=~Mask;
    if (Old!=ActiveModifiersBitmask) OnModifierStateChanged.Broadcast(Mod,bEnableState);
}

void UStatusEffectTracker::OnRep_ActiveModifiersBitmask(uint8 OldBitmask)
{
    for (uint8 i=0;i<8;++i)
    {
        const uint8 Mask=static_cast<uint8>(1u<<i);
        const bool Was=(OldBitmask&Mask)!=0;
        const bool Is=(ActiveModifiersBitmask&Mask)!=0;
        if (Was!=Is) OnModifierStateChanged.Broadcast(static_cast<EGameplayModifierType>(i),Is);
    }
}

#if !UE_BUILD_SHIPPING
bool UStatusEffectTracker::TGG_TestActive(EGameplayModifierType Type) const
{
    const uint8 Index=static_cast<uint8>(Type);
    return Index<8 && (ActiveModifiersBitmask & static_cast<uint8>(1u<<Index))!=0;
}
#endif
