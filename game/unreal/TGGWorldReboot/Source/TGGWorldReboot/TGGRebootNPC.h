#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "TGGRebootNPC.generated.h"

class UStaticMeshComponent;

UCLASS()
class TGGWORLDREBOOT_API ATGGRebootNPC : public AActor
{
    GENERATED_BODY()

public:
    ATGGRebootNPC();
    virtual void BeginPlay() override;
    virtual void Tick(float DeltaSeconds) override;

    void ConfigureRoute(const FVector& InEndPoint, float InSpeed);

private:
    UPROPERTY(VisibleAnywhere)
    TObjectPtr<UStaticMeshComponent> Visual;

    UPROPERTY(VisibleAnywhere)
    TObjectPtr<UStaticMeshComponent> HeadVisual;

    UPROPERTY(VisibleAnywhere)
    TObjectPtr<UStaticMeshComponent> LeftArmVisual;

    UPROPERTY(VisibleAnywhere)
    TObjectPtr<UStaticMeshComponent> RightArmVisual;

    UPROPERTY(VisibleAnywhere)
    TObjectPtr<UStaticMeshComponent> LeftLegVisual;

    UPROPERTY(VisibleAnywhere)
    TObjectPtr<UStaticMeshComponent> RightLegVisual;

    UPROPERTY(VisibleAnywhere)
    TObjectPtr<UStaticMeshComponent> JacketShell;

    UPROPERTY(VisibleAnywhere)
    TObjectPtr<UStaticMeshComponent> WaistBand;

    UPROPERTY(VisibleAnywhere)
    TObjectPtr<UStaticMeshComponent> AccentStrip;

    FVector StartPoint = FVector::ZeroVector;
    FVector EndPoint = FVector::ZeroVector;
    float MoveSpeed = 120.0f;
    bool bTowardEnd = true;
};
