#pragma once

#include "CoreMinimal.h"
#include "Kismet/BlueprintAsyncActionBase.h"
#include "TGGMaterialGenerator.generated.h"

UCLASS()
class TGGAISTUDIO_API TTGGMaterialGenerator : public UBlueprintAsyncActionBase
{
    GENERATED_BODY()

public:
    UPROPERTY(BlueprintAssignable)
    FOnMaterialGenerated OnGenerated;

    UPROPERTY(BlueprintAssignable)
    FOnMaterialError OnError;

    USTRUCT(BlueprintType)
    struct FMaterialSpec
    {
        GENERATED_BODY()
        UPROPERTY(EditAnywhere, BlueprintReadWrite)
        FString Name;

        UPROPERTY(EditAnywhere, BlueprintReadWrite)
        FVector4 BaseColor = FVector4(0.8f, 0.8f, 0.8f, 1.0f);

        UPROPERTY(EditAnywhere, BlueprintReadWrite)
        FVector4 Emission = FVector4(0.0f, 0.0f, 0.0f, 1.0f);

        UPROPERTY(EditAnywhere, BlueprintReadWrite)
        FVector Roughness = FVector(0.5f, 0.0f, 0.0f, 0.0f);

        UPROPERTY(EditAnywhere, BlueprintReadWrite)
        FVector Metallic = FVector(0.0f, 0.0f, 0.0f, 0.0f);

        UPROPERTY(EditAnywhere, BlueprintReadWrite)
        bool bUseNoise = false;

        UPROPERTY(EditAnywhere, BlueprintReadWrite)
        FString NoiseTexture; // Optional noise texture path
    };

    UFUNCTION(BlueprintCallable, Category="TGG|Materials")
    static TTGGMaterialGenerator* GenerateMaterial(const FMaterialSpec& Spec);

    UFUNCTION(BlueprintCallable, Category="TGG|Materials")
    void ApplyToActor(AActor* TargetActor);

protected:
    virtual void Activate() override;

private:
    FMaterialSpec Spec;

    UMaterialInstanceDynamic* CreateCustomMaterial();
};