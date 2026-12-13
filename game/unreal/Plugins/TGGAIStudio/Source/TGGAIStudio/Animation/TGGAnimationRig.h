#pragma once

#include "CoreMinimal.h"
#include "Kismet/BlueprintAsyncActionBase.h"
#include "TGGAnimationRig.generated.h"

UCLASS()
class TGGAISTUDIO_API TTGGAIAnimationRig : public UBlueprintAsyncActionBase
{
    GENERATED_BODY()

public:
    UPROPERTY(BlueprintAssignable)
    FOnAnimationRigGenerated OnGenerated;

    UPROPERTY(BlueprintAssignable)
    FOnAnimationError OnError;

    USTRUCT(BlueprintType)
    struct FJoint
    {
        GENERATED_BODY()
        UPROPERTY(EditAnywhere, BlueprintReadWrite)
        FName Name;

        UPROPERTY(EditAnywhere, BlueprintReadWrite)
        FTransform Transform;

        UPROPERTY(EditAnywhere, BlueprintReadWrite)
        FName ParentName;
    };

    USTRUCT(BlueprintType)
    struct FAnimationClip
    {
        GENERATED_BODY()
        UPROPERTY(EditAnywhere, BlueprintReadWrite)
        FName Name;

        UPROPERTY(EditAnywhere, BlueprintReadWrite)
        float Duration;

        UPROPERTY(EditAnywhere, BlueprintReadWrite)
        TArray<FTransform> Keyframes; // Per-joint keyframes
    };

    UFUNCTION(BlueprintCallable, Category="TGG|Animation")
    static TTGGAIAnimationRig* GenerateRig(const TArray<FJoint>& Joints, const TArray<FAnimationClip>& Clips);

    UFUNCTION(BlueprintCallable, Category="TGG|Animation")
    void GenerateAnimationBlueprint(const FString& BPName);

protected:
    virtual void Activate() override;

private:
    TArray<FJoint> Joints;
    TArray<FAnimationClip> Clips;

    UAnimInstance* CreateAnimationInstance(const TArray<FJoint>& Joints);
};