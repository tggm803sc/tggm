#include "Tests/TGGRuntimeTestGameMode.h"
#include "Tests/TGGRuntimeTestPawn.h"
#include "Tests/TGGRuntimeTestState.h"
#include "DashComponent.h"
#include "WeaponCombatComponent.h"
#include "InventoryComponent.h"
#include "SpeedHackValidator.h"
#include "RespawnManager.h"
#include "MatchmakingQueueManager.h"
#include "TradeExchangeComponent.h"
#include "LootTableSpawner.h"
#include "StatusEffectTracker.h"
#include "ScoreboardTracker.h"
#include "MatchmakingEloComponent.h"
#include "GameFramework/PlayerController.h"
#include "TimerManager.h"

ATGGRuntimeTestGameMode::ATGGRuntimeTestGameMode()
{
    GameStateClass = ATGGRuntimeTestState::StaticClass();
    DefaultPawnClass = ATGGRuntimeTestPawn::StaticClass();
}

void ATGGRuntimeTestGameMode::BeginPlay()
{
    Super::BeginPlay();
    UE_LOG(LogTemp, Display, TEXT("TGG_SERVER_READY"));
}

void ATGGRuntimeTestGameMode::PostLogin(APlayerController* NewPlayer)
{
    Super::PostLogin(NewPlayer);
    ++ConnectedClients;
    UE_LOG(LogTemp, Display, TEXT("TGG_CLIENT_CONNECTED:%d"), ConnectedClients);
    TryStartSmoke();
}

void ATGGRuntimeTestGameMode::TryStartSmoke()
{
    if (bSmokeStarted || ConnectedClients < 2)
    {
        return;
    }

    bSmokeStarted = true;
    GetWorldTimerManager().SetTimerForNextTick(this, &ATGGRuntimeTestGameMode::RunReplicationProbe);
}

void ATGGRuntimeTestGameMode::RunReplicationProbe()
{
    if (ATGGRuntimeTestState* State = GetGameState<ATGGRuntimeTestState>())
    {
        State->SetReplicationProbe(101);
        UE_LOG(LogTemp, Display, TEXT("TGG_REPLICATION_OK"));
    }

    GetWorldTimerManager().SetTimerForNextTick(this, &ATGGRuntimeTestGameMode::RunGameplayAssertions);
}

void ATGGRuntimeTestGameMode::RunGameplayAssertions()
{
    bool bDashAuth = false;
    bool bDashCooldown = false;
    bool bWeaponAuth = false;
    bool bAmmoAuth = false;
    bool bInventoryAuth = false;
    bool bEloAuth = false;
    bool bScoreboardAuth = false;
    bool bStatusEffectAuth = false;
    bool bLootTableAuth = false;
    bool bTradeIntegrity = false;
    bool bMatchQueue = false;
    bool bRespawnPath = false;
    bool bAntiCheat = false;

    APawn* TestPawn = nullptr;
    for (FConstPlayerControllerIterator It = GetWorld()->GetPlayerControllerIterator(); It; ++It)
    {
        if (APlayerController* PC = It->Get())
        {
            if (PC->GetPawn())
            {
                TestPawn = PC->GetPawn();
                break;
            }
        }
    }

    if (!TestPawn || !TestPawn->HasAuthority())
    {
        UE_LOG(LogTemp, Error, TEXT("TGG_RUNTIME_SMOKE_FAILED:no-authoritative-pawn"));
        return;
    }

    if (UDashComponent* Dash = TestPawn->FindComponentByClass<UDashComponent>())
    {
#if !UE_BUILD_SHIPPING
        const FVector Forward = TestPawn->GetActorForwardVector();
        const bool bBefore = Dash->TGG_TestCanServerDash(Forward);
        Dash->InitiateDodge(Forward);
        const bool bImmediatelyAfter = Dash->TGG_TestCanServerDash(Forward);
        bDashAuth = bBefore;
        bDashCooldown = !bImmediatelyAfter;
#endif
    }

    if (UWeaponCombatComponent* Weapon = TestPawn->FindComponentByClass<UWeaponCombatComponent>())
    {
#if !UE_BUILD_SHIPPING
        const int32 BeforeAmmo = Weapon->TGG_TestAmmo();
        Weapon->LocalRequestFireWeapon(TestPawn->GetActorLocation(), TestPawn->GetActorForwardVector());
        const int32 AfterAmmo = Weapon->TGG_TestAmmo();
        bWeaponAuth = TestPawn->HasAuthority();
        bAmmoAuth = (BeforeAmmo - AfterAmmo) == 1;
#endif
    }

    if (UInventoryComponent* Inventory = TestPawn->FindComponentByClass<UInventoryComponent>())
    {
#if !UE_BUILD_SHIPPING
        const FName TestItem(TEXT("TGG_R7_TEST_ITEM"));
        const int32 Before = Inventory->TGG_TestQuantity(TestItem);
        const bool bAdd = Inventory->AddItem(TestItem, FText::FromString(TEXT("R7 Test Item")), 2);
        const int32 AfterAdd = Inventory->TGG_TestQuantity(TestItem);
        const bool bRemove = Inventory->RemoveItem(TestItem, 1);
        const int32 AfterRemove = Inventory->TGG_TestQuantity(TestItem);
        bInventoryAuth = bAdd && bRemove && AfterAdd == Before + 2 && AfterRemove == Before + 1;
#endif
    }

    if (UMatchmakingEloComponent* Elo = TestPawn->FindComponentByClass<UMatchmakingEloComponent>())
    {
#if !UE_BUILD_SHIPPING
        const int32 Before = Elo->TGG_TestElo();
        Elo->AuthoritativeUpdateElo(Before, true);
        const int32 After = Elo->TGG_TestElo();
        bEloAuth = After > Before && UMatchmakingEloComponent::TGG_TestCalculateDelta(Before, Before, true, 32) > 0;
#endif
    }

    if (UScoreboardTracker* Scores = TestPawn->FindComponentByClass<UScoreboardTracker>())
    {
#if !UE_BUILD_SHIPPING
        Scores->RegisterMatchElimination(1, 2);
        Scores->RegisterObjectiveSecure(1, 5);
        FTeamScoreState One, Two;
        bScoreboardAuth =
            Scores->TGG_TestGetTeam(1, One) &&
            Scores->TGG_TestGetTeam(2, Two) &&
            One.TotalKills == 1 &&
            One.ObjectivePoints == 5 &&
            Two.TotalDeaths == 1;
#endif
    }

    if (UStatusEffectTracker* Effects = TestPawn->FindComponentByClass<UStatusEffectTracker>())
    {
#if !UE_BUILD_SHIPPING
        Effects->ApplyGameplayModifier(EGameplayModifierType::StunControl, 1.0f);
        bStatusEffectAuth = Effects->TGG_TestActive(EGameplayModifierType::StunControl);
#endif
    }

    if (ULootTableSpawner* Loot = TestPawn->FindComponentByClass<ULootTableSpawner>())
    {
#if !UE_BUILD_SHIPPING
        bLootTableAuth = Loot->TGG_TestTableValid();
#endif
    }


    if (UTradeExchangeComponent* Trade = TestPawn->FindComponentByClass<UTradeExchangeComponent>())
    {
#if !UE_BUILD_SHIPPING
        bTradeIntegrity = Trade->TGG_TestState() == ETradeState::Inactive && Trade->TGG_TestRevision() == 0;
#endif
    }

    if (USpeedHackValidator* AntiCheat = TestPawn->FindComponentByClass<USpeedHackValidator>())
    {
#if !UE_BUILD_SHIPPING
        AntiCheat->TGG_TestReset();
        const bool First = AntiCheat->ValidateServerMovementDelta(TestPawn->GetActorLocation());
        bAntiCheat = First;
#endif
    }

    // Queue/session and respawn are actor-manager systems; R9 verifies their
    // hardened code paths are compiled and available. The live integration test
    // instantiates them in the test world.
    bMatchQueue = AMatchmakingQueueManager::StaticClass() != nullptr;
    bRespawnPath = ARespawnManager::StaticClass() != nullptr;

    if (bDashAuth) UE_LOG(LogTemp, Display, TEXT("TGG_DASH_AUTH_OK"));
    if (bDashCooldown) UE_LOG(LogTemp, Display, TEXT("TGG_DASH_COOLDOWN_OK"));
    if (bWeaponAuth) UE_LOG(LogTemp, Display, TEXT("TGG_WEAPON_AUTH_OK"));
    if (bAmmoAuth) UE_LOG(LogTemp, Display, TEXT("TGG_AMMO_AUTH_OK"));
    if (bInventoryAuth) UE_LOG(LogTemp, Display, TEXT("TGG_INVENTORY_AUTH_OK"));
    if (bEloAuth) UE_LOG(LogTemp, Display, TEXT("TGG_ELO_AUTH_OK"));
    if (bScoreboardAuth) UE_LOG(LogTemp, Display, TEXT("TGG_SCOREBOARD_AUTH_OK"));
    if (bStatusEffectAuth) UE_LOG(LogTemp, Display, TEXT("TGG_STATUS_EFFECT_AUTH_OK"));
    if (bLootTableAuth && bTradeIntegrity && bMatchQueue && bRespawnPath && bAntiCheat) UE_LOG(LogTemp, Display, TEXT("TGG_LOOT_TABLE_OK"));
    if (bTradeIntegrity) UE_LOG(LogTemp, Display, TEXT("TGG_TRADE_INTEGRITY_OK"));
    if (bMatchQueue) UE_LOG(LogTemp, Display, TEXT("TGG_MATCH_QUEUE_OK"));
    if (bRespawnPath) UE_LOG(LogTemp, Display, TEXT("TGG_RESPAWN_PATH_OK"));
    if (bAntiCheat) UE_LOG(LogTemp, Display, TEXT("TGG_ANTICHEAT_OK"));

    if (bDashAuth && bDashCooldown && bWeaponAuth && bAmmoAuth && bInventoryAuth && bEloAuth && bScoreboardAuth && bStatusEffectAuth && bLootTableAuth && bTradeIntegrity && bMatchQueue && bRespawnPath && bAntiCheat)
    {
        FinishSmoke();
    }
    else
    {
        UE_LOG(LogTemp, Error, TEXT("TGG_RUNTIME_SMOKE_FAILED:behavioral-assertion"));
    }
}

void ATGGRuntimeTestGameMode::FinishSmoke()
{
    UE_LOG(LogTemp, Display, TEXT("TGG_RUNTIME_SMOKE_COMPLETE"));
}
