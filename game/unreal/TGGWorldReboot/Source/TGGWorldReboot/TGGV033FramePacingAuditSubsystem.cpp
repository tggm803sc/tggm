#include "TGGV033FramePacingAuditSubsystem.h"

#include "Engine/World.h"
#include "HAL/PlatformProcess.h"
#include "Misc/DateTime.h"
#include "Misc/FileHelper.h"

namespace
{
    constexpr float WarmupSeconds = 15.0f;
    constexpr float AuditSeconds = 90.0f;
    constexpr int32 MaxSamples = 30000;
    constexpr float P99PassThresholdMs = 50.0f;
    const TCHAR* ReceiptPath =
        TEXT("C:/Users/mjaco/.tgg_master_final/betalab/candidates/R11_UNREAL_SOURCE_REPAIR/Config/TGG_V033_FRAME_PACING_AUDIT.ini");
}

void UTGGV033FramePacingAuditSubsystem::OnWorldBeginPlay(UWorld& InWorld)
{
    Super::OnWorldBeginPlay(InWorld);
    if (!InWorld.IsGameWorld() || bEnabled) return;
    bEnabled = true;
    FrameTimesMs.Reserve(18000);
    TickHandle = FWorldDelegates::OnWorldTickStart.AddUObject(
        this, &UTGGV033FramePacingAuditSubsystem::OnGameWorldTick);
    WriteReceipt(TEXT("WAITING_RUNTIME_SAMPLES"), 0, 0, 0, 0, 0, 0, 0, 0);
}

void UTGGV033FramePacingAuditSubsystem::Deinitialize()
{
    bEnabled = false;
    if (TickHandle.IsValid())
    {
        FWorldDelegates::OnWorldTickStart.Remove(TickHandle);
        TickHandle.Reset();
    }
    FrameTimesMs.Empty();
    Super::Deinitialize();
}

void UTGGV033FramePacingAuditSubsystem::OnGameWorldTick(
    UWorld* InWorld, ELevelTick TickType, float DeltaTime)
{
    if (!bEnabled || bFinalized || InWorld != GetWorld() ||
        !InWorld || !InWorld->IsGameWorld() || DeltaTime <= 0.0f) return;

    ElapsedSeconds += DeltaTime;
    if (ElapsedSeconds <= WarmupSeconds) return;

    MeasuredSeconds += DeltaTime;
    if (FrameTimesMs.Num() < MaxSamples) FrameTimesMs.Add(DeltaTime * 1000.0f);

    if (MeasuredSeconds >= NextProgressAt && MeasuredSeconds < AuditSeconds)
    {
        NextProgressAt += 15.0f;
        WriteReceipt(TEXT("COLLECTING_RUNTIME_SAMPLES"), 0, 0, 0, 0, 0, 0, 0, 0);
    }

    if (MeasuredSeconds < AuditSeconds && FrameTimesMs.Num() < MaxSamples) return;

    bFinalized = true;
    if (FrameTimesMs.IsEmpty())
    {
        WriteReceipt(TEXT("NO_FRAME_SAMPLES"), 0, 0, 0, 0, 0, 0, 0, 0);
        return;
    }

    FrameTimesMs.Sort();
    const int32 N = FrameTimesMs.Num();
    double Sum = 0.0;
    int32 Above33 = 0, Above50 = 0, Above100 = 0;

    for (const float Ms : FrameTimesMs)
    {
        Sum += Ms;
        if (Ms > 33.334f) ++Above33;
        if (Ms > 50.0f) ++Above50;
        if (Ms > 100.0f) ++Above100;
    }

    const auto Percentile = [this, N](float Fraction)
    {
        return FrameTimesMs[FMath::Clamp(
            FMath::CeilToInt(Fraction * N) - 1, 0, N - 1)];
    };

    const float P50 = Percentile(0.5f);
    const float P95 = Percentile(0.95f);
    const float P99 = Percentile(0.99f);
    const float MaxMs = FrameTimesMs.Last();
    const float AverageMs = float(Sum / N);

    const bool bTelemetryComplete = MeasuredSeconds >= AuditSeconds;
    const bool bNoSevereHitches = Above100 == 0;
    const bool bP99Pass = P99 <= P99PassThresholdMs;
    const bool bPass = bTelemetryComplete && bNoSevereHitches && bP99Pass;

    WriteReceipt(
        bPass ? TEXT("PASS") : TEXT("FAIL"),
        P50, P95, P99, MaxMs, AverageMs,
        Above33, Above50, Above100);

    if (TickHandle.IsValid())
    {
        FWorldDelegates::OnWorldTickStart.Remove(TickHandle);
        TickHandle.Reset();
    }
}

void UTGGV033FramePacingAuditSubsystem::WriteReceipt(
    const FString& State, float P50, float P95, float P99, float MaxMs,
    float AverageMs, int32 Above33, int32 Above50, int32 Above100) const
{
    const bool bFinalState = State == TEXT("PASS") || State == TEXT("FAIL");
    const bool bTelemetryComplete = bFinalState && MeasuredSeconds >= AuditSeconds;
    const bool bNoSevereHitches = bFinalState && Above100 == 0;
    const bool bP99Pass = bFinalState && P99 <= P99PassThresholdMs;
    const bool bCertified = State == TEXT("PASS") &&
        bTelemetryComplete && bNoSevereHitches && bP99Pass;

    const FString Receipt = FString::Printf(
        TEXT("[TGGV033FramePacingAudit]\n")
        TEXT("Schema=TGG_V033_FRAME_PACING_AUDIT_V3\n")
        TEXT("ObservedAtUTC=%s\n")
        TEXT("State=%s\n")
        TEXT("WriterProcessID=%u\n")
        TEXT("SampleSource=FWorldDelegates_OnWorldTickStart\n")
        TEXT("WarmupSeconds=15\n")
        TEXT("TargetAuditSeconds=90\n")
        TEXT("MeasuredSeconds=%.3f\n")
        TEXT("FrameSamples=%d\n")
        TEXT("P50FrameMs=%.3f\n")
        TEXT("P95FrameMs=%.3f\n")
        TEXT("P99FrameMs=%.3f\n")
        TEXT("MaxFrameMs=%.3f\n")
        TEXT("AverageFrameMs=%.3f\n")
        TEXT("FramesOver33ms=%d\n")
        TEXT("FramesOver50ms=%d\n")
        TEXT("FramesOver100ms=%d\n")
        TEXT("P99PassThresholdMs=%.3f\n")
        TEXT("TelemetryComplete=%s\n")
        TEXT("NoSevereHitches=%s\n")
        TEXT("P99Pass=%s\n")
        TEXT("PassiveInGameOnly=true\n")
        TEXT("ExternalProcessLaunches=0\n")
        TEXT("GameComplete=false\n")
        TEXT("FramePacingCertified=%s\n"),
        *FDateTime::UtcNow().ToIso8601(), *State,
        FPlatformProcess::GetCurrentProcessId(),
        MeasuredSeconds, FrameTimesMs.Num(), P50, P95, P99,
        MaxMs, AverageMs, Above33, Above50, Above100,
        P99PassThresholdMs,
        bTelemetryComplete ? TEXT("true") : TEXT("false"),
        bNoSevereHitches ? TEXT("true") : TEXT("false"),
        bP99Pass ? TEXT("true") : TEXT("false"),
        bCertified ? TEXT("true") : TEXT("false"));

    // Interim samples stay PID-scoped, so a duplicate boot or short run
    // cannot replace a completed shared 90-second certification receipt.
    // Consumers still must match WriterProcessID to the tested game session.
    const FString PerProcessPath = FString::Printf(
        TEXT("C:/Users/mjaco/.tgg_master_final/betalab/candidates/R11_UNREAL_SOURCE_REPAIR/Config/TGG_V033_FRAME_PACING_PID_%u.ini"),
        FPlatformProcess::GetCurrentProcessId());
    FFileHelper::SaveStringToFile(
        Receipt, *PerProcessPath,
        FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM);
    if (bFinalState && bTelemetryComplete && FrameTimesMs.Num() > 0)
    {
        FFileHelper::SaveStringToFile(
            Receipt, ReceiptPath,
            FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM);
    }
}
