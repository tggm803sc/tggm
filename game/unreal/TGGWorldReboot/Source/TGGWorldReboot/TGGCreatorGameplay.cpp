// TGG Creator Gameplay V0.4 — opt-in runtime loop and isolated automated QA.
// No pawn possession, teleportation, saved progress mutation, or startup gameplay.
#include "CoreMinimal.h"
#include "Containers/Ticker.h"
#include "Engine/Engine.h"
#include "Engine/World.h"
#include "Engine/StaticMesh.h"
#include "Engine/StaticMeshActor.h"
#include "Components/StaticMeshComponent.h"
#include "GameFramework/Pawn.h"
#include "HAL/IConsoleManager.h"
#include "HAL/FileManager.h"
#include "Json.h"
#include "Kismet/GameplayStatics.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"

namespace TGGCreatorGameplay
{
struct FSession
{
    TWeakObjectPtr<UWorld> World;
    TArray<TWeakObjectPtr<AStaticMeshActor>> Coins;
    TArray<TWeakObjectPtr<AStaticMeshActor>> Hazards;
    int32 Score = 0;
    int32 Health = 5;
    int32 Goal = 10;
    int32 TotalCoins = 0;
    int32 TotalHazards = 0;
    float LastDamageSeconds = -10000.f;
    bool bActive = false;
    bool bWon = false;
    bool bLost = false;
};
static FSession Session;
static bool bQADone = false;
static int32 QAAttempts = 0;

static FString DevRoot()
{
    return TEXT("C:/Users/mjaco/.tgg_master_final/betalab/candidates/R11_UNREAL_SOURCE_REPAIR");
}
static FString LiveExport()
{
    return FPaths::Combine(FPaths::ProjectSavedDir(), TEXT("TGGGameCreator"), TEXT("active.tgg-game.json"));
}
static int32 ReadGoal()
{
    FString Json;
    if (!FFileHelper::LoadFileToString(Json, *LiveExport()) || Json.Len() > 100000)
        return 10;
    TSharedPtr<FJsonObject> Root;
    if (!FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(Json), Root) || !Root.IsValid())
        return 10;
    const TSharedPtr<FJsonObject>* Project = nullptr;
    if (!Root->TryGetObjectField(TEXT("project"), Project) || !Project || !Project->IsValid())
        return 10;
    double RequestedGoal = 10.0;
    (*Project)->TryGetNumberField(TEXT("targetScore"), RequestedGoal);
    return FMath::Clamp(FMath::RoundToInt(RequestedGoal), 3, 50);
}
static void Stop(UWorld* World)
{
    Session.bActive = false;
    UE_LOG(LogTemp, Display, TEXT("TGG_CREATOR_GAMEPLAY_STOP: score=%d health=%d"),Session.Score,Session.Health);
}
static void Start(UWorld* World)
{
    if (!World || !World->IsGameWorld())
    {
        UE_LOG(LogTemp, Warning, TEXT("TGG_CREATOR_GAMEPLAY_BLOCKED: game world unavailable"));
        return;
    }
    TArray<AActor*> PreviewActors;
    UGameplayStatics::GetAllActorsWithTag(World, TEXT("TGG_CREATOR_PREVIEW"), PreviewActors);
    if (PreviewActors.IsEmpty())
    {
        UE_LOG(LogTemp, Warning, TEXT("TGG_CREATOR_GAMEPLAY_BLOCKED: invoke TGG.Creator.Preview first"));
        return;
    }
    FSession Next;
    Next.World = World;
    const UStaticMesh* Sphere = LoadObject<UStaticMesh>(nullptr, TEXT("/Engine/BasicShapes/Sphere.Sphere"));
    for (AActor* Actor : PreviewActors)
    {
        AStaticMeshActor* MeshActor = Cast<AStaticMeshActor>(Actor);
        if (!MeshActor || !MeshActor->GetStaticMeshComponent()) continue;
        UStaticMeshComponent* Component = MeshActor->GetStaticMeshComponent();
        if (Component->GetStaticMesh() == Sphere)
        {
            Next.Coins.Add(MeshActor);
            continue;
        }
        const FVector Scale = MeshActor->GetActorScale3D();
        if (Scale.X <= 1.1 && Scale.Y <= 1.1 && Scale.Z >= 1.35 && Scale.Z < 2.0)
            Next.Hazards.Add(MeshActor);
    }
    if (Next.Coins.IsEmpty())
    {
        UE_LOG(LogTemp, Warning, TEXT("TGG_CREATOR_GAMEPLAY_BLOCKED: no collectible preview actors"));
        return;
    }
    Next.Goal = FMath::Min(ReadGoal(), Next.Coins.Num());
    Next.TotalCoins = Next.Coins.Num();
    Next.TotalHazards = Next.Hazards.Num();
    Next.bActive = true;
    Session = MoveTemp(Next);
    UE_LOG(LogTemp, Display, TEXT("TGG_CREATOR_GAMEPLAY_START_PASS: goal=%d tokens=%d hazards=%d hp=%d"),
        Session.Goal, Session.TotalCoins, Session.TotalHazards, Session.Health);
}
static void TouchPosition(const FVector& P)
{
    if (!Session.bActive || !Session.World.IsValid()) return;
    UWorld* World = Session.World.Get();
    for (TWeakObjectPtr<AStaticMeshActor>& TokenRef : Session.Coins)
    {
        AStaticMeshActor* Token = TokenRef.Get();
        if (!Token) continue;
        if (FVector::Dist2D(P, Token->GetActorLocation()) <= 125.f &&
            FMath::Abs(P.Z - Token->GetActorLocation().Z) < 220.f)
        {
            Token->Destroy();
            TokenRef.Reset();
            Session.Score++;
            UE_LOG(LogTemp, Display, TEXT("TGG_CREATOR_TOKEN_COLLECTED: %d/%d"),Session.Score, Session.Goal);
            if (Session.Score >= Session.Goal)
            {
                Session.bWon = true;
                Session.bActive = false;
                UE_LOG(LogTemp, Display, TEXT("TGG_CREATOR_GAMEPLAY_WIN: goal=%d score=%d"), Session.Goal, Session.Score);
                return;
            }
        }
    }
    for (TWeakObjectPtr<AStaticMeshActor>& Ref : Session.Hazards)
    {
        AStaticMeshActor* Hazard = Ref.Get();
        if (!Hazard) continue;
        if (FVector::Dist2D(P, Hazard->GetActorLocation()) <= 120.f &&
            FMath::Abs(P.Z - Hazard->GetActorLocation().Z) < 250.f &&
            World->GetTimeSeconds() - Session.LastDamageSeconds >= 1.75f)
        {
            Session.Health = FMath::Max(0, Session.Health - 1);
            Session.LastDamageSeconds = World->GetTimeSeconds();
            UE_LOG(LogTemp, Display, TEXT("TGG_CREATOR_HAZARD_HIT: health=%d"),Session.Health);
            if (Session.Health == 0)
            {
                Session.bLost = true;
                Session.bActive = false;
                UE_LOG(LogTemp, Display, TEXT("TGG_CREATOR_GAMEPLAY_LOSS: health depleted"));
            }
            return;
        }
    }
}
static void Status(UWorld* World)
{
    UE_LOG(LogTemp, Display, TEXT("TGG_CREATOR_GAMEPLAY_STATUS: active=%d score=%d/%d hp=%d won=%d lost=%d tokens=%d hazards=%d"),
        Session.bActive, Session.Score, Session.Goal, Session.Health,
        Session.bWon, Session.bLost, Session.TotalCoins,Session.TotalHazards);
}
static bool GameplayTick(float DeltaTime)
{
    if (Session.bActive && Session.World.IsValid())
    {
        UWorld* World = Session.World.Get();
        APawn* Player = UGameplayStatics::GetPlayerPawn(World, 0);
        if (Player) TouchPosition(Player->GetActorLocation());
        if (GEngine)
        {
            const FString HUD = FString::Printf(TEXT("TGG CREATOR | TOKENS %d/%d | HEALTH %d | PREVIEW SESSION"),
                Session.Score,Session.Goal,Session.Health);
            GEngine->AddOnScreenDebugMessage(905511,.20f,FColor::Cyan,HUD);
        }
    }
    return true;
}
static bool QATick(float DeltaTime)
{
#if !UE_BUILD_SHIPPING
    if (bQADone) return false;
    ++QAAttempts;
    UWorld* World = nullptr;
    if (GEngine) for (const FWorldContext& C : GEngine->GetWorldContexts())
    {
        UWorld* Candidate = C.World();
        if (Candidate && Candidate->IsGameWorld() && Candidate->HasBegunPlay())
        {
            World = Candidate;
            break;
        }
    }
    if (!World && QAAttempts < 20) return true;
    bQADone = true;
    const FString Root = DevRoot();
    const FString GatePath = FPaths::Combine(Root,TEXT("Config"),TEXT("TGG_CREATOR_GAMEPLAY_QA_GATE.ini"));
    FString Gate;
    if (!World || !FPaths::FileExists(FPaths::Combine(Root,TEXT("TGGWorldReboot.uproject"))) ||
        !FFileHelper::LoadFileToString(Gate,*GatePath) || !Gate.Contains(TEXT("RunGameplayQA=true")))
        return false;
    const FString ReportPath = FPaths::Combine(Root,TEXT("Config"),TEXT("TGG_CREATOR_GAMEPLAY_QA_RECEIPT.ini"));
    const FString Fixture = LiveExport();
    if (FPaths::FileExists(Fixture))
    {
        FFileHelper::SaveStringToFile(TEXT("[TGGCreatorGameplayQA]\nState=BLOCKED_EXISTING_EXPORT\nRetailCertified=false\n"),*ReportPath);
        return false;
    }
    IFileManager::Get().MakeDirectory(*FPaths::GetPath(Fixture),true);
    const FString FixtureJson = TEXT("{\"format\":\"TGGGameCreator-v1\",\"project\":{\"id\":\"tgg-v04-gameplay-qa\",")
        TEXT("\"name\":\"TGG GAMEPLAY QA\",\"genre\":\"city\",\"dimension\":\"3D\",")
        TEXT("\"theme\":\"neon\",\"speed\":6,\"targetScore\":5,")
        TEXT("\"collectibleCount\":14,\"obstacleCount\":12,\"worldSize\":32}}");
    const bool bCreated=FFileHelper::SaveStringToFile(FixtureJson,*Fixture,FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM);
    const bool bPreview=bCreated&&IConsoleManager::Get().ProcessUserConsoleInput(TEXT("TGG.Creator.Preview"),*GLog,World);
    const bool bStart=bPreview&&IConsoleManager::Get().ProcessUserConsoleInput(TEXT("TGG.Creator.Gameplay.Start"),*GLog,World);
    const int32 InitialCoins=Session.TotalCoins;
    const int32 InitialHazards=Session.TotalHazards;
    FVector CoinPoint=FVector::ZeroVector;
    FVector HazardPoint=FVector::ZeroVector;
    bool bHasCoin=false,bHasHazard=false;
    for(const auto& Ref: Session.Coins) if(Ref.IsValid()){CoinPoint=Ref->GetActorLocation();bHasCoin=true;break;}
    for(const auto& Ref: Session.Hazards) if(Ref.IsValid()){HazardPoint=Ref->GetActorLocation();bHasHazard=true;break;}
    if(bHasCoin) TouchPosition(CoinPoint);
    const int32 CollectedScore=Session.Score;
    if(bHasHazard) TouchPosition(HazardPoint);
    const int32 AfterHealth=Session.Health;
    Stop(World);
    const bool bClear=IConsoleManager::Get().ProcessUserConsoleInput(TEXT("TGG.Creator.Clear"),*GLog,World);
    TArray<AActor*> Remaining;
    UGameplayStatics::GetAllActorsWithTag(World,TEXT("TGG_CREATOR_PREVIEW"),Remaining);
    const bool bDeleted=bCreated&&IFileManager::Get().Delete(*Fixture,false,false,true);
    const bool bPassed=bCreated&&bPreview&&bStart&&bHasCoin&&bHasHazard&&
        InitialCoins==14&&InitialHazards>0&&CollectedScore>=1&&AfterHealth==4&&
        bClear&&Remaining.Num()==0&&bDeleted;
    const FString Report=FString::Printf(
        TEXT("[TGGCreatorGameplayQA]\nSchema=TGG_CREATOR_GAMEPLAY_QA_V1\nState=%s\n")
        TEXT("PreviewDispatched=%s\nGameplayStarted=%s\nInitialTokens=%d\nInitialHazards=%d\n")
        TEXT("TokenScoreAfterTouch=%d\nHealthAfterHazard=%d\nRemainingActorsAfterClear=%d\n")
        TEXT("FixtureDeleted=%s\nHumanControlTested=false\nGameComplete=false\nRetailCertified=false\n"),
        bPassed?TEXT("PASS"):TEXT("FAIL"),bPreview?TEXT("true"):TEXT("false"),
        bStart?TEXT("true"):TEXT("false"),InitialCoins,InitialHazards,CollectedScore,AfterHealth,Remaining.Num(),
        bDeleted?TEXT("true"):TEXT("false"));
    FFileHelper::SaveStringToFile(Report,*ReportPath,FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM);
    UE_LOG(LogTemp,Display,TEXT("TGG_CREATOR_GAMEPLAY_QA: %s score=%d health=%d cleanup=%d deleted=%d"),
        bPassed?TEXT("PASS"):TEXT("FAIL"),CollectedScore,AfterHealth,Remaining.Num(),bDeleted);
#endif
    return false;
}
static bool RegisterTickers()
{
    FTSTicker::GetCoreTicker().AddTicker(FTickerDelegate::CreateStatic(&GameplayTick),0.10f);
#if !UE_BUILD_SHIPPING
    FTSTicker::GetCoreTicker().AddTicker(FTickerDelegate::CreateStatic(&QATick),3.0f);
#endif
    return true;
}
static const bool RegisteredTickers=RegisterTickers();
static FAutoConsoleCommandWithWorld StartCommand(TEXT("TGG.Creator.Gameplay.Start"),
    TEXT("Opt-in native collectible/hazard scoring for current TGG Creator preview"),
    FConsoleCommandWithWorldDelegate::CreateStatic(&Start));
static FAutoConsoleCommandWithWorld StopCommand(TEXT("TGG.Creator.Gameplay.Stop"),
    TEXT("Stop the Creator gameplay session without changing the player or saves"),
    FConsoleCommandWithWorldDelegate::CreateStatic(&Stop));
static FAutoConsoleCommandWithWorld StatusCommand(TEXT("TGG.Creator.Gameplay.Status"),
    TEXT("Display score and health of the active Creator preview session"),
    FConsoleCommandWithWorldDelegate::CreateStatic(&Status));
}
