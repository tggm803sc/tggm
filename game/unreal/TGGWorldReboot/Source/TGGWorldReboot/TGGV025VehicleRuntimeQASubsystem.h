#pragma once

#include "CoreMinimal.h"
#include "Subsystems/WorldSubsystem.h"
#include "TimerManager.h"
#include "TGGV025VehicleRuntimeQASubsystem.generated.h"

UCLASS()
class TGGWORLDREBOOT_API UTGGV025VehicleRuntimeQASubsystem : public UWorldSubsystem
{
    GENERATED_BODY()

public:
    // Legacy operator/QA tool: not instantiated by the playable game.
    // Migrate to an isolated, explicitly authorized external runner before re-enabling.
    virtual bool ShouldCreateSubsystem(UObject* Outer) const override { return false; }
    virtual void OnWorldBeginPlay(UWorld& InWorld) override;

private:
    FTimerHandle SampleTimer;
    TArray<double> RamSamplesGB;
    TArray<uint32> TerminatedDuplicatePIDs;
    int32 ConsecutiveHealthySamples = 0;
    bool bCoupeLoaded = false;
    int32 CoupeMaterialSlots = 0;
    FString CoupeObjectPath;
    FString CoupeAssetSHA256;

    void CaptureSample();
    void WriteReceipt(const TCHAR* State);
    FString ComputeSHA256(const FString& FilePath) const;
    int32 CountTGGWorldProcesses() const;
    void TerminateDuplicateTGGWorldProcesses();
};
