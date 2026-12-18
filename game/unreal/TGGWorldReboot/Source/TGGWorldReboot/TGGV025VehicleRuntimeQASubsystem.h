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
