#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "TGGRebootVehicle.generated.h"

class USceneComponent;
class UStaticMeshComponent;
class USpotLightComponent;
class UPointLightComponent;

UCLASS()
class TGGWORLDREBOOT_API ATGGRebootVehicle : public AActor
{
    GENERATED_BODY()

public:
    ATGGRebootVehicle();
    virtual void BeginPlay() override;
    virtual void Tick(float DeltaSeconds) override;

    void ConfigureRoute(const FVector& InEndPoint, float InSpeed);

private:
    UPROPERTY(VisibleAnywhere) TObjectPtr<USceneComponent> SceneRoot;

    UPROPERTY(VisibleAnywhere) TObjectPtr<UStaticMeshComponent> Body;
    UPROPERTY(VisibleAnywhere) TObjectPtr<UStaticMeshComponent> Hood;
    UPROPERTY(VisibleAnywhere) TObjectPtr<UStaticMeshComponent> Trunk;
    UPROPERTY(VisibleAnywhere) TObjectPtr<UStaticMeshComponent> Cabin;
    UPROPERTY(VisibleAnywhere) TObjectPtr<UStaticMeshComponent> Windshield;
    UPROPERTY(VisibleAnywhere) TObjectPtr<UStaticMeshComponent> RearGlass;
    UPROPERTY(VisibleAnywhere) TObjectPtr<UStaticMeshComponent> LeftWindow;
    UPROPERTY(VisibleAnywhere) TObjectPtr<UStaticMeshComponent> RightWindow;

    UPROPERTY(VisibleAnywhere) TObjectPtr<UStaticMeshComponent> FrontLeftWheel;
    UPROPERTY(VisibleAnywhere) TObjectPtr<UStaticMeshComponent> FrontRightWheel;
    UPROPERTY(VisibleAnywhere) TObjectPtr<UStaticMeshComponent> RearLeftWheel;
    UPROPERTY(VisibleAnywhere) TObjectPtr<UStaticMeshComponent> RearRightWheel;

    UPROPERTY(VisibleAnywhere) TObjectPtr<UStaticMeshComponent> FrontLeftHub;
    UPROPERTY(VisibleAnywhere) TObjectPtr<UStaticMeshComponent> FrontRightHub;
    UPROPERTY(VisibleAnywhere) TObjectPtr<UStaticMeshComponent> RearLeftHub;
    UPROPERTY(VisibleAnywhere) TObjectPtr<UStaticMeshComponent> RearRightHub;

    UPROPERTY(VisibleAnywhere) TObjectPtr<UStaticMeshComponent> ChassisPlate;
    UPROPERTY(VisibleAnywhere) TObjectPtr<UStaticMeshComponent> HydraulicFrontAnchor;
    UPROPERTY(VisibleAnywhere) TObjectPtr<UStaticMeshComponent> HydraulicRearAnchor;
    UPROPERTY(VisibleAnywhere) TObjectPtr<UStaticMeshComponent> FrontBumper;
    UPROPERTY(VisibleAnywhere) TObjectPtr<UStaticMeshComponent> RearBumper;
    UPROPERTY(VisibleAnywhere) TObjectPtr<UStaticMeshComponent> LeftChromeRail;
    UPROPERTY(VisibleAnywhere) TObjectPtr<UStaticMeshComponent> RightChromeRail;
    UPROPERTY(VisibleAnywhere) TObjectPtr<UStaticMeshComponent> LeftPinstripe;
    UPROPERTY(VisibleAnywhere) TObjectPtr<UStaticMeshComponent> RightPinstripe;
    UPROPERTY(VisibleAnywhere) TObjectPtr<UStaticMeshComponent> LeftSideSkirt;
    UPROPERTY(VisibleAnywhere) TObjectPtr<UStaticMeshComponent> RightSideSkirt;

    UPROPERTY(VisibleAnywhere) TObjectPtr<UStaticMeshComponent> FrontLightBar;
    UPROPERTY(VisibleAnywhere) TObjectPtr<UStaticMeshComponent> RearLightBar;
    UPROPERTY(VisibleAnywhere) TObjectPtr<UStaticMeshComponent> LeftHeadlamp;
    UPROPERTY(VisibleAnywhere) TObjectPtr<UStaticMeshComponent> RightHeadlamp;
    UPROPERTY(VisibleAnywhere) TObjectPtr<UStaticMeshComponent> LeftTailLamp;
    UPROPERTY(VisibleAnywhere) TObjectPtr<UStaticMeshComponent> RightTailLamp;

    UPROPERTY(VisibleAnywhere) TObjectPtr<USpotLightComponent> LeftHeadlightBeam;
    UPROPERTY(VisibleAnywhere) TObjectPtr<USpotLightComponent> RightHeadlightBeam;
    UPROPERTY(VisibleAnywhere) TObjectPtr<UPointLightComponent> LeftTailGlow;
    UPROPERTY(VisibleAnywhere) TObjectPtr<UPointLightComponent> RightTailGlow;

    FVector StartPoint = FVector::ZeroVector;
    FVector EndPoint = FVector::ZeroVector;
    FVector VisualBaseLocation = FVector::ZeroVector;
    float MoveSpeed = 350.0f;
    float WheelSpinDegrees = 0.0f;
    float SuspensionPhase = 0.0f;
    bool bTowardEnd = true;
};
