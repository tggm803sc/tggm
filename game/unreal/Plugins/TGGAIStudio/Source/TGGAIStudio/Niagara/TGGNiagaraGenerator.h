#pragma once

#include "CoreMinimal.h"
#include "Kismet/BlueprintAsyncActionBase.h"
#include "TGGNiagaraGenerator.generated.h"

UCLASS()
class TGGAISTUDIO_API TTGGaNiagaraGenerator : public UBlueprintAsyncActionBase
{
    GENERATED_BODY()

public:
    UPROPERTY(BlueprintAssignable)
    FOnNiagaraEffectGenerated OnGenerated;

    UPROPERTY(BlueprintAssignable)
    FOnNiagaraError OnError;

    USTRUCT(BlueprintType)
    struct FEffectParams
    {
        GENERATED_BODY()
        UPROPERTY(EditAnywhere, BlueprintReadWrite)
        FString EffectType; // "explosion", "fire", "smoke", "magic", "debri"

        UPROPERTY(EditAnywhere, BlueprintReadWrite)
        FVector Location = FVector::ZeroVector;

        UPROPERTY(EditAnywhere, BlueprintReadWrite)
        FVector Scale = FVector(1.0f, 1.0f, 1.0f);

        UPROPERTY(EditAnywhere, BlueprintReadWrite)
        float Duration = 5.0f;

        UPROPERTY(EditAnywhere, BlueprintReadWrite)
        FColor PrimaryColor = FColor(255, 255, 255);

        UPROPERTY(EditAnywhere, BlueprintReadWrite)
        FColor SecondaryColor = FColor(0, 0, 0);
    };

    UFUNCTION(BlueprintCallable, Category="TGG|Niagara")
    static TTGGaNiagaraGenerator* GenerateEffect(const FEffectParams& Params);

    UFUNCTION(BlueprintCallable, Category="TGG|Niagara")
    void ApplyToComponent(UNiagaraComponent* Component);

protected:
    virtual void Activate() override;

private:
    FEffectParams Params;

    UNiagaraSystem* CreateEffectSystem();
};