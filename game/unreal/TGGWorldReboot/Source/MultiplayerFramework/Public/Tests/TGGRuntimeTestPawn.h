#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Character.h"
#include "TGGRuntimeTestPawn.generated.h"

class UDashComponent;
class UWeaponCombatComponent;
class UInventoryComponent;
class UTGGRuntimeClientProbeComponent;
class USpeedHackValidator;
class UTradeExchangeComponent;
class ULootTableSpawner;
class UStatusEffectTracker;
class UScoreboardTracker;
class UMatchmakingEloComponent;

UCLASS()
class MULTIPLAYERFRAMEWORK_API ATGGRuntimeTestPawn : public ACharacter
{
    GENERATED_BODY()

public:
    ATGGRuntimeTestPawn();

protected:
    UPROPERTY(VisibleAnywhere)
    UDashComponent* DashComponent;

    UPROPERTY(VisibleAnywhere)
    UWeaponCombatComponent* WeaponCombatComponent;

    UPROPERTY(VisibleAnywhere)
    UInventoryComponent* InventoryComponent;

    UPROPERTY(VisibleAnywhere)
    UTGGRuntimeClientProbeComponent* RuntimeClientProbe;

    UPROPERTY(VisibleAnywhere)
    USpeedHackValidator* SpeedHackValidator;

    UPROPERTY(VisibleAnywhere)
    UTradeExchangeComponent* TradeExchangeComponent;

    UPROPERTY(VisibleAnywhere)
    ULootTableSpawner* LootTableSpawner;

    UPROPERTY(VisibleAnywhere)
    UStatusEffectTracker* StatusEffectTracker;

    UPROPERTY(VisibleAnywhere)
    UScoreboardTracker* ScoreboardTracker;

    UPROPERTY(VisibleAnywhere)
    UMatchmakingEloComponent* MatchmakingEloComponent;
};
