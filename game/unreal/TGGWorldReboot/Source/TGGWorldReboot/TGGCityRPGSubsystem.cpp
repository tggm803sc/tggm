#include "TGGCityRPGSubsystem.h"
#include "TGGNativeQAPolicy.h"

#include "Components/StaticMeshComponent.h"
#include "DrawDebugHelpers.h"
#include "Engine/Engine.h"
#include "Engine/StaticMesh.h"
#include "Engine/StaticMeshActor.h"
#include "Engine/World.h"
#include "GameFramework/Pawn.h"
#include "GameFramework/PlayerController.h"
#include "InputCoreTypes.h"
#include "Kismet/GameplayStatics.h"
#include "Stats/Stats.h"

namespace
{
    const FName CitySaveSlot(TEXT("TGG_CITY_RPG_PLAYER_01"));
    constexpr int32 XPPerLevel = 150;
    constexpr float InteractionRadius = 325.f;
}

TStatId UTGGCityRPGSubsystem::GetStatId() const
{
    RETURN_QUICK_DECLARE_CYCLE_STAT(UTGGCityRPGSubsystem, STATGROUP_Tickables);
}

int32 UTGGCityRPGSubsystem::GetLevel() const
{
    return Profile ? 1 + FMath::Max(0, Profile->XP) / XPPerLevel : 1;
}

void UTGGCityRPGSubsystem::InitializeDistricts()
{
    Districts.Reset();
    auto Add = [this](const TCHAR* Name, FVector Center, FVector Pickup, FVector Dropoff,
        const TCHAR* Job, const TCHAR* Landmark, int32 Level, int32 Money, int32 Experience, int32 Rep)
    {
        FTGGCityDistrict D;
        D.Name = Name; D.Center = Center; D.Pickup = Pickup; D.Dropoff = Dropoff;
        D.Job = Job; D.Landmark = Landmark;
        D.MinimumLevel = Level; D.CashReward = Money; D.XPReward = Experience; D.RepReward = Rep;
        Districts.Add(MoveTemp(D));
    };
    Add(TEXT("STARTER SQUARE"), FVector(0,0,160), FVector(800,400,160),
        FVector(2900,600,160), TEXT("First Delivery"), TEXT("Starter Garage and Job Board"), 1, 175, 150, 12);
    Add(TEXT("COMMERCE ROW"), FVector(3500,0,160), FVector(3900,550,160),
        FVector(4800,2400,160), TEXT("Market Supply Run"), TEXT("Market and Service Center"), 1, 260, 150, 15);
    Add(TEXT("ARTS QUARTER"), FVector(-2200,3500,160), FVector(-900,3900,160),
        FVector(700,4900,160), TEXT("Studio Equipment Pickup"), TEXT("Recording Studio"), 2, 350, 150, 20);
    Add(TEXT("HARBOR POINT"), FVector(3400,4600,160), FVector(2600,5800,160),
        FVector(5400,6200,160), TEXT("Harbor Courier"), TEXT("Harbor Warehouse"), 3, 475, 150, 25);
    Add(TEXT("NORTH HEIGHTS"), FVector(-3300,7300,160), FVector(-2500,7700,160),
        FVector(-1100,8500,160), TEXT("Executive Contract"), TEXT("Premium Garage and Property Office"), 4, 625, 200, 35);
}

void UTGGCityRPGSubsystem::AddVisual(UStaticMesh* Mesh, const FVector& Location,
    const FVector& Scale, bool bSolid)
{
    UWorld* World = GetWorld();
    if (!World || !Mesh) return;
    FActorSpawnParameters Params;
    Params.SpawnCollisionHandlingOverride = ESpawnActorCollisionHandlingMethod::AlwaysSpawn;
    AStaticMeshActor* Actor = World->SpawnActor<AStaticMeshActor>(
        AStaticMeshActor::StaticClass(), Location, FRotator::ZeroRotator, Params);
    if (!Actor) return;
    UStaticMeshComponent* Visual = Actor->GetStaticMeshComponent();
    Visual->SetMobility(EComponentMobility::Movable);
    Visual->SetStaticMesh(Mesh);
    Visual->SetWorldScale3D(Scale);
    Visual->SetCollisionEnabled(bSolid ? ECollisionEnabled::QueryAndPhysics : ECollisionEnabled::NoCollision);
}

void UTGGCityRPGSubsystem::PopulateCity()
{
    // Additive prototype geometry: the existing city, player, missions, and saves remain intact.
    // District architecture is decorative and non-blocking until collision/navigation is individually QA'd.
    if (!CubeMesh || !CylinderMesh) return;
    for (int32 i = 0; i < Districts.Num(); ++i)
    {
        const FVector Center = Districts[i].Center;
        AddVisual(CylinderMesh, Center + FVector(0,0,-90), FVector(2.2f,2.2f,0.22f));
        AddVisual(CylinderMesh, Center + FVector(0,0,150), FVector(.32f,.32f,3.7f));
        for (int32 Block = 0; Block < 6; ++Block)
        {
            const float Side = Block % 2 == 0 ? -1.f : 1.f;
            const float Along = ((Block / 2) - 1) * 560.f;
            const float H = 260.f + (Block % 3) * 130.f;
            const FVector Pos = Center + FVector(Along, Side * 570.f, H / 2 - 100.f);
            AddVisual(CubeMesh, Pos, FVector(2.5f,1.9f,H/100.f));
        }
        // Two sidewalk bands communicate separate walkable business districts.
        AddVisual(CubeMesh, Center + FVector(0,350,-130), FVector(21.f,1.5f,.15f));
        AddVisual(CubeMesh, Center + FVector(0,-350,-130), FVector(21.f,1.5f,.15f));
        // Pickup and delivery beacons make objective destinations visible.
        AddVisual(SphereMesh, Districts[i].Pickup, FVector(.75f,.75f,.75f));
        AddVisual(SphereMesh, Districts[i].Dropoff, FVector(.55f,.55f,.55f));
    }
    // Initial garage: one existing approved coupe mesh, without claiming it is drivable.
    if (CoupeMesh)
    {
        AddVisual(CoupeMesh, FVector(700,-950,135), FVector(1,1,1));
        AddVisual(CoupeMesh, FVector(1050,-950,135), FVector(1,1,1));
    }
}

void UTGGCityRPGSubsystem::OnWorldBeginPlay(UWorld& InWorld)
{
    Super::OnWorldBeginPlay(InWorld);
    if (!InWorld.IsGameWorld() || InWorld.GetNetMode() == NM_DedicatedServer) return;
    CubeMesh = LoadObject<UStaticMesh>(nullptr, TEXT("/Engine/BasicShapes/Cube.Cube"));
    CylinderMesh = LoadObject<UStaticMesh>(nullptr, TEXT("/Engine/BasicShapes/Cylinder.Cylinder"));
    SphereMesh = LoadObject<UStaticMesh>(nullptr, TEXT("/Engine/BasicShapes/Sphere.Sphere"));
    CoupeMesh = LoadObject<UStaticMesh>(nullptr,
        TEXT("/Game/TGG/Vehicles/Level01/SM_TGG_Player_TGG01_Coupe.SM_TGG_Player_TGG01_Coupe"));

    if (!TGGNativeQA::IsEnabled())
    {
        if (USaveGame* Existing = UGameplayStatics::LoadGameFromSlot(CitySaveSlot.ToString(), 0))
        {
            Profile = Cast<UTGGCityRPGSaveGame>(Existing);
        }
    }
    if (!Profile)
    {
        Profile = Cast<UTGGCityRPGSaveGame>(
            UGameplayStatics::CreateSaveGameObject(UTGGCityRPGSaveGame::StaticClass()));
    }
    InitializeDistricts();
    PopulateCity();
    bStarted = Profile != nullptr;
}

void UTGGCityRPGSubsystem::SaveProgress()
{
    if (TGGNativeQA::IsEnabled()) return;
    if (Profile)
    {
        UGameplayStatics::SaveGameToSlot(Profile, CitySaveSlot.ToString(), 0);
    }
}

bool UTGGCityRPGSubsystem::IsCompleted(int32 Index) const
{
    return Profile && ((Profile->CompletedJobsMask & (1 << Index)) != 0);
}

void UTGGCityRPGSubsystem::ApplyAvatarStyle(APawn* Pawn)
{
    if (!Pawn || !SphereMesh) return;
    if (!StyleToken)
    {
        StyleToken = NewObject<UStaticMeshComponent>(Pawn, TEXT("TGGCityRPGStyleToken"));
        if (!StyleToken) return;
        StyleToken->SetMobility(EComponentMobility::Movable);
        StyleToken->SetCollisionEnabled(ECollisionEnabled::NoCollision);
        StyleToken->SetupAttachment(Pawn->GetRootComponent());
        StyleToken->RegisterComponent();
    }
    const int32 Choice = Profile ? Profile->AvatarStyle % 3 : 0;
    StyleToken->SetStaticMesh(Choice == 0 ? SphereMesh : (Choice == 1 ? CubeMesh : CylinderMesh));
    StyleToken->SetRelativeLocation(FVector(0,0,125));
    StyleToken->SetRelativeScale3D(FVector(.22f,.22f,.22f));
}

FString UTGGCityRPGSubsystem::GetNavigation(const FVector& From, const FVector& To) const
{
    const FVector Delta = To - From;
    const int32 Meters = FMath::RoundToInt(FVector::Dist2D(From, To) / 100.f);
    const FString EastWest = Delta.X >= 0.f ? TEXT("E") : TEXT("W");
    const FString NorthSouth = Delta.Y >= 0.f ? TEXT("N") : TEXT("S");
    return FString::Printf(TEXT("%d m %s%s"), Meters, *NorthSouth, *EastWest);
}

void UTGGCityRPGSubsystem::ShowHUD(const FString& Details)
{
    if (!GEngine || !Profile) return;
    const FString Text = FString::Printf(
        TEXT("TGG WORLD | CITY RPG     LEVEL %d    CASH $%d    XP %d    REP %d\n%s\n[E] Interact   [C] Change character style (%d/3)"),
        GetLevel(), Profile->Cash, Profile->XP, Profile->Reputation, *Details, Profile->AvatarStyle + 1);
    GEngine->AddOnScreenDebugMessage(455784, .33f, FColor::Cyan, Text);
}

void UTGGCityRPGSubsystem::Tick(float DeltaSeconds)
{
    if (!bStarted || !Profile || !GetWorld()) return;
    APawn* Pawn = UGameplayStatics::GetPlayerPawn(GetWorld(), 0);
    APlayerController* PC = UGameplayStatics::GetPlayerController(GetWorld(), 0);
    if (!Pawn || !PC || !PC->IsLocalController()) return;
    const FVector P = Pawn->GetActorLocation();
    const bool Interact = PC->WasInputKeyJustPressed(EKeys::E);
    if (PC->WasInputKeyJustPressed(EKeys::C))
    {
        Profile->AvatarStyle = (Profile->AvatarStyle + 1) % 3;
        ApplyAvatarStyle(Pawn);
        SaveProgress();
    }

    FString Prompt;
    FVector Destination = FVector::ZeroVector;
    bool bHasTarget = false;
    if (Profile->ActiveJob >= 0 && Districts.IsValidIndex(Profile->ActiveJob))
    {
        const int32 JobIndex = Profile->ActiveJob;
        const FTGGCityDistrict& Job = Districts[JobIndex];
        const bool bPickup = Profile->MissionStage == 0;
        Destination = bPickup ? Job.Pickup : Job.Dropoff;
        bHasTarget = true;
        Prompt = FString::Printf(TEXT("MISSION: %s | %s | GPS: %s"),
            *Job.Job, bPickup ? TEXT("Collect supplies") : TEXT("Deliver supplies"), *GetNavigation(P, Destination));
        if (FVector::Dist2D(P, Destination) <= InteractionRadius)
        {
            Prompt += TEXT("\nPress E to complete objective");
            if (Interact)
            {
                if (bPickup)
                {
                    Profile->MissionStage = 1;
                }
                else
                {
                    Profile->Cash += Job.CashReward;
                    Profile->XP += Job.XPReward;
                    Profile->Reputation += Job.RepReward;
                    Profile->CompletedJobsMask |= 1 << JobIndex;
                    Profile->ActiveJob = -1;
                    Profile->MissionStage = 0;
                    LastMessage = FString::Printf(
                        TEXT("JOB COMPLETE +$%d +%d XP +%d REP | LEVEL %d"),
                        Job.CashReward, Job.XPReward, Job.RepReward, GetLevel());
                }
                SaveProgress();
            }
        }
    }
    else
    {
        float Closest = TNumericLimits<float>::Max();
        int32 ClosestIndex = INDEX_NONE;
        for (int32 i = 0; i < Districts.Num(); ++i)
        {
            const float D = FVector::Dist2D(P, Districts[i].Center);
            if (D < Closest) { Closest = D; ClosestIndex = i; }
        }
        if (Districts.IsValidIndex(ClosestIndex))
        {
            const FTGGCityDistrict& Hub = Districts[ClosestIndex];
            Destination = Hub.Center;
            bHasTarget = true;
            Prompt = FString::Printf(TEXT("NEAREST: %s | %s | %s"),
                *Hub.Name, *Hub.Landmark, *GetNavigation(P, Hub.Center));
            if (Closest <= InteractionRadius)
            {
                if (GetLevel() < Hub.MinimumLevel)
                {
                    Prompt += FString::Printf(TEXT("\nLOCKED: Reach level %d to unlock jobs and services"),
                        Hub.MinimumLevel);
                }
                else if (IsCompleted(ClosestIndex))
                {
                    Prompt += TEXT("\nArea unlocked | Local job completed");
                }
                else
                {
                    Prompt += FString::Printf(TEXT("\nPress E: %s | $%d + %d XP + %d REP"),
                        *Hub.Job, Hub.CashReward, Hub.XPReward, Hub.RepReward);
                    if (Interact)
                    {
                        Profile->ActiveJob = ClosestIndex;
                        Profile->MissionStage = 0;
                        SaveProgress();
                    }
                }
            }
        }
    }
    if (!LastMessage.IsEmpty()) Prompt += FString::Printf(TEXT("\n%s"), *LastMessage);
    UIAccumulator += DeltaSeconds;
    if (UIAccumulator >= .18f)
    {
        UIAccumulator = 0.f;
        ShowHUD(Prompt);
    }
    if (bHasTarget)
    {
        DrawDebugLine(GetWorld(), P + FVector(0,0,95), Destination + FVector(0,0,120),
            FColor::Yellow, false, .18f, 0, 3.5f);
        DrawDebugSphere(GetWorld(), Destination, 180.f, 12, FColor::Yellow, false, .18f, 0, 2.5f);
    }
}