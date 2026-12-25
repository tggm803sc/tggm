#pragma once

#include "CoreMinimal.h"
#include "GameFramework/SaveGame.h"
#include "Subsystems/WorldSubsystem.h"
#include "TGGNativeQAPolicy.h"
#include "TGGCityRPGSubsystem.generated.h"

class UStaticMesh;
class UStaticMeshComponent;

UCLASS()
class TGGWORLDREBOOT_API UTGGCityRPGSaveGame : public USaveGame
{
    GENERATED_BODY()
public:
    UPROPERTY() int32 Cash = 250;
    UPROPERTY() int32 XP = 0;
    UPROPERTY() int32 Reputation = 0;
    UPROPERTY() int32 CompletedJobsMask = 0;
    UPROPERTY() int32 ActiveJob = -1;
    UPROPERTY() int32 MissionStage = 0;
    UPROPERTY() int32 AvatarStyle = 0;
};

struct FTGGCityDistrict
{
    FString Name;
    FVector Center = FVector::ZeroVector;
    FVector Pickup = FVector::ZeroVector;
    FVector Dropoff = FVector::ZeroVector;
    FString Job;
    FString Landmark;
    int32 MinimumLevel = 1;
    int32 CashReward = 100;
    int32 XPReward = 150;
    int32 RepReward = 10;
};

UCLASS()
class TGGWORLDREBOOT_API UTGGCityRPGSubsystem : public UTickableWorldSubsystem
{
    GENERATED_BODY()
public:
    virtual bool ShouldCreateSubsystem(UObject* Outer) const override
    {
        return !TGGNativeQA::IsHouseWalkEnabled() && Super::ShouldCreateSubsystem(Outer);
    }
    virtual void OnWorldBeginPlay(UWorld& InWorld) override;
    virtual void Tick(float DeltaSeconds) override;
    virtual TStatId GetStatId() const override;
    virtual bool IsTickable() const override { return bStarted; }

private:
    bool bStarted = false;
    float UIAccumulator = 0.f;
    FString LastMessage;
    TArray<FTGGCityDistrict> Districts;

    UPROPERTY() TObjectPtr<UTGGCityRPGSaveGame> Profile;
    UPROPERTY() TObjectPtr<UStaticMesh> CubeMesh;
    UPROPERTY() TObjectPtr<UStaticMesh> CylinderMesh;
    UPROPERTY() TObjectPtr<UStaticMesh> SphereMesh;
    UPROPERTY() TObjectPtr<UStaticMesh> CoupeMesh;
    UPROPERTY() TObjectPtr<UStaticMeshComponent> StyleToken;

    void InitializeDistricts();
    void PopulateCity();
    void AddVisual(UStaticMesh* Mesh, const FVector& Location, const FVector& Scale, bool bSolid=false);
    void SaveProgress();
    void ApplyAvatarStyle(class APawn* Pawn);
    int32 GetLevel() const;
    FString GetNavigation(const FVector& From, const FVector& To) const;
    void ShowHUD(const FString& Details);
    bool IsCompleted(int32 Index) const;
};