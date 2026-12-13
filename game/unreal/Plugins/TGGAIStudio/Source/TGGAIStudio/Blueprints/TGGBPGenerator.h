#pragma once

#include "CoreMinimal.h"
#include "Kismet/BlueprintAsyncActionBase.h"
#include "TGGBPGenerator.generated.h"

UCLASS()
class TGGAISTUDIO_API UTGGBPGenerator : public UBlueprintAsyncActionBase
{
    GENERATED_BODY()

public:
    UPROPERTY(BlueprintAssignable)
    FOnBPGenerated OnGenerated;

    UPROPERTY(BlueprintAssignable)
    FOnBPError OnError;

    UFUNCTION(BlueprintCallable, Category="TGG|Blueprints")
    static UTGGBPGenerator* GenerateBP(const FString& BPName, const FString& ParentClass, const TArray<FString>& Features);

    UFUNCTION(BlueprintCallable, Category="TGG|Blueprints")
    void Regenerate();

    UFUNCTION(BlueprintCallable, Category="TGG|Blueprints")
    void EditBP(const FString& BPPath, const TArray<FString>& Edits);

protected:
    virtual void Activate() override;

private:
    FString BPName;
    FString ParentClass;
    TArray<FString> Features;
};