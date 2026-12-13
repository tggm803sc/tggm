#pragma once

#include "CoreMinimal.h"
#include "Kismet/BlueprintAsyncActionBase.h"
#include "TGGCCGenerator.generated.h"

UCLASS()
class TGGAISTUDIO_API TTGCCGenerator : public UBlueprintAsyncActionBase
{
    GENERATED_BODY()

public:
    UPROPERTY(BlueprintAssignable)
    FOnCCGenerated OnGenerated;

    UPROPERTY(BlueprintAssignable)
    FOnCCError OnError;

    UPROPERTY(BlueprintReadWrite, BlueprintReadOnly)
    FString GeneratedCode;

    UFUNCTION(BlueprintCallable, Category="TGG|C++")
    static TTGCCGenerator* GenerateCC(const FString& ClassName, const FString& BaseClass, const TArray<FString>& Interfaces);

    UFUNCTION(BlueprintCallable, Category="TGG|C++")
    void FixErrors(const FString& ErrorLog);

protected:
    virtual void Activate() override;

private:
    FString ClassName;
    FString BaseClass;
    TArray<FString> Interfaces;

    FString GenerateHeader(const FString& Name, const FString& Base);
    FString GenerateSource(const FString& Name, const FString& Base);
    TArray<FString> ParseErrors(const FString& ErrorLog);
    FString ApplyFix(const FString& Error, const FString& FixPattern);
};