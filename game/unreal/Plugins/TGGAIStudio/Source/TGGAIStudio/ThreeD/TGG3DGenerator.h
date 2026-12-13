#pragma once

#include "CoreMinimal.h"
#include "Kismet/BlueprintAsyncActionBase.h"
#include "TGG3DGenerator.generated.h"

UCLASS()
class TGGAISTUDIO_API UTGGAI3DGenerator : public UBlueprintAsyncActionBase
{
    GENERATED_BODY()

public:
    UPROPERTY(BlueprintAssignable)
    FOn3DObjectGenerated OnGenerated;

    UPROPERTY(BlueprintAssignable)
    FOn3DError OnError;

    USTRUCT(BlueprintType)
    struct F3DObjectParams
    {
        GENERATED_BODY()
        UPROPERTY(EditAnywhere, BlueprintReadWrite)
        FString ObjectType; // "cube", "sphere", "capsule", "plane", "cylinder"

        UPROPERTY(EditAnywhere, BlueprintReadWrite)
        FVector Dimensions = FVector(100.0f, 100.0f, 100.0f);

        UPROPERTY(EditAnywhere, BlueprintReadWrite)
        FVector Position = FVector::ZeroVector;

        UPROPERTY(EditAnywhere, BlueprintReadWrite)
        FRotator Rotation = FRotator::ZeroRotator;

        UPROPERTY(EditAnywhere, BlueprintReadWrite)
        FString Material; // Material name or path
    };

    UFUNCTION(BlueprintCallable, Category="TGG|3D Generation")
    static UTGGAI3DGenerator* GenerateObject(const F3DObjectParams& Params);

    UFUNCTION(BlueprintCallable, Category="TGG|3D Generation")
    void GenerateScene(const TArray<F3DObjectParams>& Objects);

protected:
    virtual void Activate() override;

private:
    F3DObjectParams Params;

    UStaticMeshComponent* CreateMeshComponent(const F3DObjectParams& P);
    UMaterialInstanceDynamic* CreateDynamicMaterial(const FString& MatName);
};