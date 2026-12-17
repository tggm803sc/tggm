#include "Tests/TGGRuntimeTestPawn.h"
#include "DashComponent.h"
#include "WeaponCombatComponent.h"
#include "InventoryComponent.h"
#include "Tests/TGGRuntimeClientProbeComponent.h"
#include "SpeedHackValidator.h"
#include "TradeExchangeComponent.h"
#include "LootTableSpawner.h"
#include "StatusEffectTracker.h"
#include "ScoreboardTracker.h"
#include "MatchmakingEloComponent.h"

ATGGRuntimeTestPawn::ATGGRuntimeTestPawn()
{
    bReplicates = true;

    DashComponent = CreateDefaultSubobject<UDashComponent>(TEXT("DashComponent"));
    WeaponCombatComponent = CreateDefaultSubobject<UWeaponCombatComponent>(TEXT("WeaponCombatComponent"));
    InventoryComponent = CreateDefaultSubobject<UInventoryComponent>(TEXT("InventoryComponent"));
    RuntimeClientProbe = CreateDefaultSubobject<UTGGRuntimeClientProbeComponent>(TEXT("RuntimeClientProbe"));
    SpeedHackValidator = CreateDefaultSubobject<USpeedHackValidator>(TEXT("SpeedHackValidator"));
    TradeExchangeComponent = CreateDefaultSubobject<UTradeExchangeComponent>(TEXT("TradeExchangeComponent"));
    LootTableSpawner = CreateDefaultSubobject<ULootTableSpawner>(TEXT("LootTableSpawner"));
    StatusEffectTracker = CreateDefaultSubobject<UStatusEffectTracker>(TEXT("StatusEffectTracker"));
    ScoreboardTracker = CreateDefaultSubobject<UScoreboardTracker>(TEXT("ScoreboardTracker"));
    MatchmakingEloComponent = CreateDefaultSubobject<UMatchmakingEloComponent>(TEXT("MatchmakingEloComponent"));
}
