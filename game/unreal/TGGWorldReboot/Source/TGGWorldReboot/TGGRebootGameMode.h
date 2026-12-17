#pragma once

#include "CoreMinimal.h"
#include "GameFramework/GameModeBase.h"
#include "TGGRebootGameMode.generated.h"

class UStaticMesh;
class AStaticMeshActor;

UCLASS()
class TGGWORLDREBOOT_API ATGGRebootGameMode : public AGameModeBase
{
    GENERATED_BODY()

public:
    ATGGRebootGameMode();

    virtual void BeginPlay() override;
    virtual void Tick(float DeltaSeconds) override;

    int32 GetCoreCount() const { return CoreCount; }
    bool IsMissionComplete() const { return CoreCount >= 3; }
    bool IsCampaignComplete() const { return bCampaignComplete; }
    int32 GetCash() const { return Cash; }
    int32 GetXP() const { return XP; }

private:
    UPROPERTY()
    TObjectPtr<UStaticMesh> CubeMesh;

    UPROPERTY()
    TObjectPtr<UStaticMesh> SphereMesh;

    TArray<FVector> ObjectivePoints;
    TArray<bool> ObjectiveCollected;
    TArray<TWeakObjectPtr<AActor>> ObjectiveMarkers;

    int32 CoreCount = 0;
    int32 Cash = 0;
    int32 XP = 0;
    bool bCampaignComplete = false;
    FVector LoadedPlayerLocation = FVector(0.0f, 0.0f, 260.0f);
    bool bHasLoadedLocation = false;

    void LoadProgress();
    void BuildCity();
    void BuildPopulation();
    void BuildTraffic();
    void BuildMission();
    void UpdateMission();
    void SaveProgress();
    void RunAutomatedPlaytest(float DeltaSeconds);
    void RunAutomatedMissionTest(float DeltaSeconds);
    void RunAutomatedCompletionStateTest(float DeltaSeconds);
    void InitializeColdRestartVerification();
    void RunAutomatedColdRestartTest(float DeltaSeconds);

    bool bColdRestartResumeMode = false;
    bool bColdRestartFinished = false;
    float ColdRestartElapsed = 0.0f;
    int32 ColdRestartStage = 0;
    bool bColdRestartOriginalCampaignComplete = false;
    bool bColdRestartLiveSaveExistedBefore = false;
    TArray<uint8> ColdRestartLiveSaveBefore;

    bool bCompletionVerificationFinished = false;
    float CompletionVerificationElapsed = 0.0f;

    bool bMissionVerificationMode = false;
    float MissionVerificationElapsed = 0.0f;
    int32 MissionVerificationStage = 0;
    int32 MissionOriginalCoreCount = 0;
    int32 MissionOriginalCash = 0;
    int32 MissionOriginalXP = 0;
    FVector MissionOriginalPawnLocation = FVector::ZeroVector;
    bool bMissionOriginalPawnLocationValid = false;
    TArray<uint8> MissionLiveSaveBefore;
    bool bMissionLiveSaveExistedBefore = false;

    float VerificationElapsed = 0.0f;
    bool bVerificationStarted = false;
    bool bVerificationFinished = false;
    FVector VerificationNPCStart = FVector::ZeroVector;
    FVector VerificationVehicleStart = FVector::ZeroVector;
    TWeakObjectPtr<AActor> VerificationNPC;
    TWeakObjectPtr<AActor> VerificationVehicle;

    AStaticMeshActor* SpawnMesh(UStaticMesh* Mesh, const FVector& Location, const FVector& Scale, bool bCollision);
    void SpawnNeonLight(const FVector& Location, const FLinearColor& Color, float Intensity, float Radius);
};
