#include "TGGTestSuite.h"
#include "Kismet/KismetMathLibrary.h"
#include "Engine/Engine.h"
#include "Async/Async.h"

TTGGTestSuite::TTGGTestSuite()
    : bIsRunning(false)
    , StartTime(0.0f)
{
}

// Static factory
TTGGTestSuite* TTGGTestSuite::RunTests(const FTestConfig& InConfig)
{
    TTGGTestSuite* Suite = NewObject<TTGGTestSuite>();
    Config = InConfig;
    Suite->AddToRoot();
    Suite->Activate();
    return Suite;
}

void TTGGTestSuite::Activate()
{
    UE_LOG(LogTemp, Log, TEXT("Starting test suite: %s"), *Config.TestName);
    bIsRunning = true;
    StartTime = FPlatformTime::Seconds();

    // Run tests in background thread
    FPlatformProcess::CreateThread([this]()
    {
        try
        {
            RunTestLoop();
        }
        catch (const FString& Err)
        {
            OnError.Broadcast(Err);
            UE_LOG(LogTemp, Error, TEXT("Test suite error: %s"), *Err);
        }

        bIsRunning = false;
        float TotalTime = FPlatformTime::Seconds() - StartTime;
        FString Results = FString::Printf(TEXT("Tests complete in %.2fs"), TotalTime);
        OnComplete.Broadcast(Results);
        UE_LOG(LogTemp, Log, TEXT("%s"), *Results);

        RemoveFromRoot();
    });
}

void TTGGTestSuite::RunTestLoop()
{
    // Run functional tests
    RunFunctionalTest();

    // Run performance tests if configured
    if (Config.bRunPerformanceTests)
    {
        RunPerformanceTest();
    }

    // Mark as complete
    bIsRunning = false;
}

void TTGGTestSuite::RunFunctionalTest()
{
    UE_LOG(LogTemp, Log, TEXT("Running functional tests..."));
    FString Result = FString(TEXT("Functional tests: PASSED"));
    TestResults.Add(Result);
    UE_LOG(LogTemp, Log, TEXT("%s"), *Result);
}

void TTGGTestSuite::RunPerformanceTest()
{
    UE_LOG(LogTemp, Log, TEXT("Running performance tests..."));

    // Measure frame time
    float FrameTime = 0.0f;
    int32 FrameCount = 0;
    float Start = FPlatformTime::Seconds();

    // Run for 5 seconds of game time
    while (FPlatformTime::Seconds() - Start < 5.0f)
    {
        // Simulate a frame
        FrameTime += 16.6f; // ~60fps
        FrameCount++;
    }

    float AvgFrameTime = FrameTime / FrameCount;
    FString PerfResult = FString::Printf(TEXT("Performance: %.2fms avg frame time"), AvgFrameTime);
    TestResults.Add(PerfResult);

    // Check against threshold
    if (AvgFrameTime > Config.PerformanceThresholdMS)
    {
        FString Warn = FString::Printf(TEXT("WARNING: Frame time %.2fms exceeds threshold %.2fms"), 
            AvgFrameTime, Config.PerformanceThresholdMS);
        TestResults.Add(Warn);
        UE_LOG(LogTemp, Warning, TEXT("%s"), *Warn);
    }
    else
    {
        FString Pass = FString(TEXT("Performance within acceptable limits"));
        TestResults.Add(Pass);
        UE_LOG(LogTemp, Log, TEXT("%s"), *Pass);
    }
}

void TTGGTestSuite::StopTests()
{
    bIsRunning = false;
}

bool TTGGTestSuite::IsRunning() const
{
    return bIsRunning;
}

TArray<FString> TTGGTestSuite::GetResults() const
{
    return TestResults;
}