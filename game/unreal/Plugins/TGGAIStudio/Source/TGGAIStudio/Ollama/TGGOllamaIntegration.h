#pragma once

#include "CoreMinimal.h"
#include "Kismet/BlueprintAsyncActionBase.h"
#include "TGGOllamaIntegration.generated.h"

UCLASS()
class TGGAISTUDIO_API TTGGOllamaIntegration : public UBlueprintAsyncActionBase
{
    GENERATED_BODY()

public:
    UPROPERTY(BlueprintAssignable)
    FOnOllamaResponse OnResponse;

    UPROPERTY(BlueprintAssignable)
    FOnOllamaError OnError;

    USTRUCT(BlueprintType)
    struct FPromptData
    {
        GENERATED_BODY()
        UPROPERTY(EditAnywhere, BlueprintReadWrite)
        FString ModelName = TEXT("llama2");

        UPROPERTY(EditAnywhere, BlueprintReadWrite)
        FString Prompt;

        UPROPERTY(EditAnywhere, BlueprintReadWrite)
        float Temperature = 0.7f;

        UPROPERTY(EditAnywhere, BlueprintReadWrite)
        int32 MaxTokens = 512;
    };

    UFUNCTION(BlueprintCallable, Category="TGG|Ollama")
    static TTGGOllamaIntegration* Connect(const FPromptData& Data);

    UFUNCTION(BlueprintCallable, Category="TGG|Ollama")
    void Disconnect();

    UFUNCTION(BlueprintReadOnly, Category="TGG|Ollama")
    bool IsConnected() const;

    UFUNCTION(BlueprintCallable, Category="TGG|Ollama")
    TArray<FString> ListAvailableModels();

private:
    FPromptData PromptData;
    bool bIsConnected;

    void SendRequest();
};