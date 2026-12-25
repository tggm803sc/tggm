#pragma once
#include "CoreMinimal.h"
#include "Subsystems/WorldSubsystem.h"
#include "TimerManager.h"
#include "TGGNativeQAPolicy.h"
#include "TGGFidelitySurfacePassSubsystem.generated.h"
class AStaticMeshActor;
class UMaterialInterface;
UCLASS()
class TGGWORLDREBOOT_API UTGGFidelitySurfacePassSubsystem : public UWorldSubsystem
{
    GENERATED_BODY()
public:
    virtual bool ShouldCreateSubsystem(UObject* Outer) const override
    {
        return !TGGNativeQA::IsHouseWalkEnabled() && Super::ShouldCreateSubsystem(Outer);
    }
    virtual void OnWorldBeginPlay(UWorld& InWorld) override;
    virtual void Deinitialize() override;
private:
    FTimerHandle StartTimer;
    FTimerHandle WorkTimer;
    TArray<TWeakObjectPtr<AStaticMeshActor>> Candidates;
    int32 Cursor = 0;
    int32 RoadChanged = 0;
    int32 FacadeChanged = 0;
    int32 UtilityChanged = 0;
    int32 MeshSkipped = 0;
    bool bStarted = false;
    UPROPERTY() TObjectPtr<UMaterialInterface> WetConcrete;
    UPROPERTY() TObjectPtr<UMaterialInterface> Gunmetal;
    UPROPERTY() TObjectPtr<UMaterialInterface> Steel;
    void CollectCandidates();
    void ProcessBatch();
    void WriteReceipt(const FString& State) const;
};