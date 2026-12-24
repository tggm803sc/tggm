#pragma once
#include "CoreMinimal.h"
#include "Subsystems/WorldSubsystem.h"
#include "TimerManager.h"
#include "TGGV032PixelAuditSubsystem.generated.h"

UCLASS()
class TGGWORLDREBOOT_API UTGGV032PixelAuditSubsystem : public UWorldSubsystem
{
    GENERATED_BODY()
public:
    // Legacy operator/QA tool: not instantiated by the playable game.
    // Migrate to an isolated, explicitly authorized external runner before re-enabling.
    virtual bool ShouldCreateSubsystem(UObject* Outer) const override { return false; }
    virtual void OnWorldBeginPlay(UWorld& InWorld) override;
    virtual void Deinitialize() override;
private:
    FTimerHandle AuditTimer;
    FDateTime SessionStartUtc;
    int32 AttemptCount = 0;
    bool bComplete = false;
    void TryAuditPng();
    void WriteReceipt(const FString& Status, const FString& Reason,
                      int32 Width, int32 Height, int64 Sampled,
                      int32 HistogramBins, int32 MinLuma, int32 MaxLuma,
                      double MeanLuma, int64 CyanPixels, int64 MagentaPixels,
                      uint32 Crc32, bool bScreenshotFresh) const;
};