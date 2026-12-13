#pragma once

#include "CoreMinimal.h"
#include "Kismet/BlueprintAsyncActionBase.h"
#include "TGGTestSuite.generated.h"

UCLASS()
class TGGAISTUDIO_API TTGGTestSuite : public UBlueprintAsyncActionBase
{
    GENERATED_BODY()

public:
    UPROPERTY(BlueprintAssignable)
    FOnTestSuiteComplete OnComplete;

    UPROPERTY(BlueprintAssignable)
    FOnTestError OnError;

    USTRUCT(BlueprintType)
    struct FTestConfig
    {
        GENERATED_BODY()
        UPROPERTY(EditAnywhere, BlueprintReadWrite)
        FString TestName;

        UPROPERTY(EditAnywhere, BlueprintReadWrite)
        TArray<FString> TestCases;

        UPROPERTY(EditAnywhere, BlueprintReadWrite)
        bool bRunPerformanceTests = false;

        UPROPERTY(EditAnywhere, BlueprintReadWrite)
        float PerformanceThresholdMS = 16.0f; // 60fps target
    };

    UFUNCTION(BlueprintCallable, Category="TGG|Tests")
    static TTGGTestSuite* RunTests(const FTestConfig& Config);

    UFUNCTION(BlueprintCallable, Category="TGG|Tests")
    void StopTests();

    UFUNCTION(BlueprintReadOnly, Category="TGG|Tests")
    bool IsRunning() const;

    UFUNCTION(BlueprintReadOnly, Category="TGG|Tests")
    TArray<FString> GetResults() const;

protected:
    virtual void Activate() override;

private:
    FTestConfig Config;
    bool bIsRunning;
    TArray<FString> TestResults;
    float StartTime;

    void RunTestLoop();
    void RunPerformanceTest();
    void RunFunctionalTest();
};