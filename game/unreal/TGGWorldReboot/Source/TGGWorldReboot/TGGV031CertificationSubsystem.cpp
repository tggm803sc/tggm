#include "TGGV031CertificationSubsystem.h"

#include "TGGRebootSaveGame.h"
#include "Engine/World.h"
#include "HAL/IConsoleManager.h"
#include "HAL/PlatformTime.h"
#include "Kismet/GameplayStatics.h"
#include "Misc/FileHelper.h"
#include "TimerManager.h"

namespace
{
    const TCHAR* SerializationReceiptPath =
        TEXT("C:/Users/mjaco/.tgg_master_final/betalab/candidates/R11_UNREAL_SOURCE_REPAIR/Config/TGG_V031_SERIALIZATION_AUDIT.ini");

    const TCHAR* FrameReceiptPath =
        TEXT("C:/Users/mjaco/.tgg_master_final/betalab/candidates/R11_UNREAL_SOURCE_REPAIR/Config/TGG_V031_FRAME_PACING_QA.ini");

    const TCHAR* TestSlot = TEXT("TGG_V031_CERT_AUDIT_SLOT");
}

void UTGGV031CertificationSubsystem::OnWorldBeginPlay(UWorld& InWorld)
{
    Super::OnWorldBeginPlay(InWorld);

    if (!InWorld.IsGameWorld())
    {
        return;
    }

    ConfigureDeterministicFramePacing();

    // V031 safety repair: certification is read/verify-only.
    // No process enumeration or termination is performed here.
    RunSerializationAudit();
    ScheduleNextFrame();
}

void UTGGV031CertificationSubsystem::ConfigureDeterministicFramePacing()
{
    IConsoleVariable* IdleCVar =
        IConsoleManager::Get().FindConsoleVariable(TEXT("t.IdleWhenNotForeground"));

    if (!IdleCVar)
    {
        return;
    }

    OriginalIdleWhenNotForeground = IdleCVar->GetInt();

    if (OriginalIdleWhenNotForeground != 0)
    {
        IdleCVar->Set(0, ECVF_SetByCode);
        bBackgroundThrottleAdjusted = true;
    }
}

void UTGGV031CertificationSubsystem::RestoreFramePacingEnvironment()
{
    if (!bBackgroundThrottleAdjusted || OriginalIdleWhenNotForeground < 0)
    {
        return;
    }

    if (IConsoleVariable* IdleCVar =
        IConsoleManager::Get().FindConsoleVariable(TEXT("t.IdleWhenNotForeground")))
    {
        IdleCVar->Set(OriginalIdleWhenNotForeground, ECVF_SetByCode);
    }

    bBackgroundThrottleAdjusted = false;
}

void UTGGV031CertificationSubsystem::RunSerializationAudit()
{
    UGameplayStatics::DeleteGameInSlot(TestSlot, 0);

    UTGGRebootSaveGame* Save = Cast<UTGGRebootSaveGame>(
        UGameplayStatics::CreateSaveGameObject(UTGGRebootSaveGame::StaticClass()));

    const bool bObjectCreated = Save != nullptr;
    bool bWritePass = false;
    bool bLoadPass = false;
    bool bValuesPass = false;
    bool bCleanupPass = false;

    if (Save)
    {
        Save->CoresCollected = 3;
        Save->Cash = 3131;
        Save->XP = 931;
        Save->LastPlayerLocation = FVector(31.0f, -31.0f, 131.0f);
        Save->bCampaignComplete = true;

        bWritePass = UGameplayStatics::SaveGameToSlot(Save, TestSlot, 0);

        USaveGame* RawLoaded = bWritePass
            ? UGameplayStatics::LoadGameFromSlot(TestSlot, 0)
            : nullptr;

        UTGGRebootSaveGame* Loaded = Cast<UTGGRebootSaveGame>(RawLoaded);
        bLoadPass = Loaded != nullptr;

        if (Loaded)
        {
            bValuesPass =
                Loaded->CoresCollected == 3 &&
                Loaded->Cash == 3131 &&
                Loaded->XP == 931 &&
                Loaded->LastPlayerLocation.Equals(FVector(31.0f, -31.0f, 131.0f), 0.01f) &&
                Loaded->bCampaignComplete;
        }
    }

    if (UGameplayStatics::DoesSaveGameExist(TestSlot, 0))
    {
        bCleanupPass = UGameplayStatics::DeleteGameInSlot(TestSlot, 0);
    }
    else
    {
        bCleanupPass = true;
    }

    const bool bPass =
        bObjectCreated &&
        bWritePass &&
        bLoadPass &&
        bValuesPass &&
        bCleanupPass;

    const FString Receipt = FString::Printf(
        TEXT("[TGGWorldV031SerializationAudit]\n")
        TEXT("Schema=TGG_WORLD_V031_SERIALIZATION_AUDIT_V2\n")
        TEXT("Slot=%s\n")
        TEXT("IsolatedTestSlot=true\n")
        TEXT("ProductionSaveMutated=false\n")
        TEXT("ObjectCreated=%s\n")
        TEXT("WritePass=%s\n")
        TEXT("LoadPass=%s\n")
        TEXT("ValuesRoundTripPass=%s\n")
        TEXT("CleanupPass=%s\n")
        TEXT("ExpectedCores=3\n")
        TEXT("ExpectedCash=3131\n")
        TEXT("ExpectedXP=931\n")
        TEXT("ExpectedLocation=31.000,-31.000,131.000\n")
        TEXT("ExpectedCampaignComplete=true\n")
        TEXT("ProcessTerminationDisabled=true\n")
        TEXT("SingleOwnerTakeover=false\n")
        TEXT("TerminatedOlderRuntimeCount=0\n")
        TEXT("ColdRestartMemoryClearProof=PENDING\n")
        TEXT("OverallPass=%s\n"),
        TestSlot,
        bObjectCreated ? TEXT("true") : TEXT("false"),
        bWritePass ? TEXT("true") : TEXT("false"),
        bLoadPass ? TEXT("true") : TEXT("false"),
        bValuesPass ? TEXT("true") : TEXT("false"),
        bCleanupPass ? TEXT("true") : TEXT("false"),
        bPass ? TEXT("true") : TEXT("false"));

    FFileHelper::SaveStringToFile(
        Receipt,
        SerializationReceiptPath,
        FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM);
}

void UTGGV031CertificationSubsystem::ScheduleNextFrame()
{
    if (UWorld* World = GetWorld())
    {
        World->GetTimerManager().SetTimerForNextTick(
            FTimerDelegate::CreateUObject(this, &UTGGV031CertificationSubsystem::CaptureFrame));
    }
}

void UTGGV031CertificationSubsystem::CaptureFrame()
{
    const double Now = FPlatformTime::Seconds();

    if (WarmupFramesRemaining > 0)
    {
        --WarmupFramesRemaining;
        LastFrameTime = Now;
        ScheduleNextFrame();
        return;
    }

    if (LastFrameTime > 0.0)
    {
        FrameDeltaMs.Add((Now - LastFrameTime) * 1000.0);
    }

    LastFrameTime = Now;

    if (FrameDeltaMs.Num() >= TargetFrameSamples)
    {
        FinalizeFramePacing();
        return;
    }

    ScheduleNextFrame();
}

void UTGGV031CertificationSubsystem::FinalizeFramePacing()
{
    if (FrameDeltaMs.IsEmpty())
    {
        RestoreFramePacingEnvironment();
        return;
    }

    TArray<double> Sorted = FrameDeltaMs;
    Sorted.Sort();

    double Sum = 0.0;
    double MaxMs = 0.0;
    int32 Over33 = 0;
    int32 Over50 = 0;
    int32 Over100 = 0;

    for (const double Ms : FrameDeltaMs)
    {
        Sum += Ms;
        MaxMs = FMath::Max(MaxMs, Ms);
        if (Ms > 33.333) ++Over33;
        if (Ms > 50.0) ++Over50;
        if (Ms > 100.0) ++Over100;
    }

    const int32 Count = Sorted.Num();
    const auto Percentile = [&Sorted, Count](double P)
    {
        const int32 Index = FMath::Clamp(
            FMath::FloorToInt((Count - 1) * P),
            0,
            Count - 1);
        return Sorted[Index];
    };

    const double Mean = Sum / static_cast<double>(Count);
    const double Median = Percentile(0.50);
    const double P95 = Percentile(0.95);
    const double P99 = Percentile(0.99);

    const bool bComplete = Count == TargetFrameSamples;
    const bool bNoSevereHitches = Over100 == 0;
    const bool bP99Under50 = P99 <= 50.0;
    const bool bPass = bComplete && bNoSevereHitches && bP99Under50;

    const FString Receipt = FString::Printf(
        TEXT("[TGGWorldV031FramePacingQA]\n")
        TEXT("Schema=TGG_WORLD_V031_FRAME_PACING_QA_V3\n")
        TEXT("CaptureMode=GAME_THREAD_NEXT_TICK_INTERVALS\n")
        TEXT("ProcessTerminationDisabled=true\n")
        TEXT("BackgroundThrottleControlled=true\n")
        TEXT("IdleWhenNotForegroundOriginal=%d\n")
        TEXT("IdleWhenNotForegroundDuringQA=0\n")
        TEXT("WarmupFrames=720\n")
        TEXT("SampleCount=%d\n")
        TEXT("TargetSampleCount=%d\n")
        TEXT("MeanDeltaMs=%.4f\n")
        TEXT("MedianDeltaMs=%.4f\n")
        TEXT("P95DeltaMs=%.4f\n")
        TEXT("P99DeltaMs=%.4f\n")
        TEXT("MaxDeltaMs=%.4f\n")
        TEXT("FramesOver33_333ms=%d\n")
        TEXT("FramesOver50ms=%d\n")
        TEXT("FramesOver100ms=%d\n")
        TEXT("NoSevereHitches=%s\n")
        TEXT("P99Under50ms=%s\n")
        TEXT("TelemetryComplete=%s\n")
        TEXT("OverallPass=%s\n"),
        OriginalIdleWhenNotForeground,
        Count,
        TargetFrameSamples,
        Mean,
        Median,
        P95,
        P99,
        MaxMs,
        Over33,
        Over50,
        Over100,
        bNoSevereHitches ? TEXT("true") : TEXT("false"),
        bP99Under50 ? TEXT("true") : TEXT("false"),
        bComplete ? TEXT("true") : TEXT("false"),
        bPass ? TEXT("true") : TEXT("false"));

    FFileHelper::SaveStringToFile(
        Receipt,
        FrameReceiptPath,
        FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM);

    RestoreFramePacingEnvironment();
}
