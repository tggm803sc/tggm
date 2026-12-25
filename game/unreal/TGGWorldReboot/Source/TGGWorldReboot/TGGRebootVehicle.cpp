#include "TGGRebootVehicle.h"
#include "Engine/StaticMesh.h"

#include "Components/PointLightComponent.h"
#include "Components/SceneComponent.h"
#include "Components/SpotLightComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Materials/MaterialInterface.h"
#include "UObject/ConstructorHelpers.h"

namespace
{
    UStaticMeshComponent* MakePart(
        AActor* Owner,
        USceneComponent* Parent,
        const TCHAR* Name,
        const FVector& Location,
        const FVector& Scale,
        const FRotator& Rotation = FRotator::ZeroRotator)
    {
        UStaticMeshComponent* Part = Owner->CreateDefaultSubobject<UStaticMeshComponent>(Name);
        Part->SetupAttachment(Parent);
        Part->SetCollisionEnabled(ECollisionEnabled::NoCollision);
        Part->SetRelativeLocation(Location);
        Part->SetRelativeScale3D(Scale);
        Part->SetRelativeRotation(Rotation);
        return Part;
    }

    void Paint(UStaticMeshComponent* Part, UMaterialInterface* BaseMaterial, const FLinearColor& Color, UObject* Outer)
    {
        if (!Part || !BaseMaterial)
        {
            return;
        }

        UMaterialInstanceDynamic* DynamicMaterial = UMaterialInstanceDynamic::Create(BaseMaterial, Outer);
        if (DynamicMaterial)
        {
            DynamicMaterial->SetVectorParameterValue(TEXT("Color"), Color);
            Part->SetMaterial(0, DynamicMaterial);
        }
    }

    UMaterialInstanceDynamic* MakePBRMaterial(
        UObject* Outer,
        UMaterialInterface* Parent,
        const FLinearColor& BaseColor,
        float Metallic,
        float Roughness,
        float Specular,
        const FLinearColor& EmissiveColor = FLinearColor::Black,
        float EmissiveStrength = 0.0f)
    {
        if (!Outer || !Parent)
        {
            return nullptr;
        }

        UMaterialInstanceDynamic* MID = UMaterialInstanceDynamic::Create(Parent, Outer);
        if (!MID)
        {
            return nullptr;
        }

        MID->SetVectorParameterValue(TEXT("BaseColorFactor"), BaseColor);
        MID->SetScalarParameterValue(TEXT("MetallicFactor"), Metallic);
        MID->SetScalarParameterValue(TEXT("RoughnessFactor"), Roughness);
        MID->SetScalarParameterValue(TEXT("SpecularFactor"), Specular);
        MID->SetVectorParameterValue(TEXT("EmissiveFactor"), EmissiveColor);
        MID->SetScalarParameterValue(TEXT("EmissiveStrength"), EmissiveStrength);
        return MID;
    }

    void ApplySlot(UStaticMeshComponent* Mesh, int32 Slot, UMaterialInstanceDynamic* Material)
    {
        if (Mesh && Material && Slot >= 0 && Slot < Mesh->GetNumMaterials())
        {
            Mesh->SetMaterial(Slot, Material);
        }
    }
}

ATGGRebootVehicle::ATGGRebootVehicle()
{
    PrimaryActorTick.bCanEverTick = true;

    SceneRoot = CreateDefaultSubobject<USceneComponent>(TEXT("SceneRoot"));
    SetRootComponent(SceneRoot);
    SceneRoot->SetMobility(EComponentMobility::Movable);

    Body = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("Body"));
    Body->SetupAttachment(SceneRoot);
    Body->SetMobility(EComponentMobility::Movable);
    Body->SetCollisionEnabled(ECollisionEnabled::NoCollision);
    Body->SetRelativeScale3D(FVector(2.72f, 0.98f, 0.24f));

    Hood = MakePart(this, Body, TEXT("Hood"), FVector(78.0f, 0.0f, 34.0f), FVector(0.72f, 0.90f, 0.10f));
    Trunk = MakePart(this, Body, TEXT("Trunk"), FVector(-82.0f, 0.0f, 32.0f), FVector(0.66f, 0.88f, 0.10f));
    Cabin = MakePart(this, Body, TEXT("Cabin"), FVector(-8.0f, 0.0f, 62.0f), FVector(0.92f, 0.76f, 0.36f));

    Windshield = MakePart(this, Cabin, TEXT("Windshield"), FVector(56.0f, 0.0f, 8.0f), FVector(0.025f, 0.88f, 0.72f), FRotator(0.0f, -14.0f, 0.0f));
    RearGlass = MakePart(this, Cabin, TEXT("RearGlass"), FVector(-56.0f, 0.0f, 8.0f), FVector(0.025f, 0.88f, 0.68f), FRotator(0.0f, 14.0f, 0.0f));
    LeftWindow = MakePart(this, Cabin, TEXT("LeftWindow"), FVector(0.0f, -52.0f, 10.0f), FVector(0.72f, 0.025f, 0.62f));
    RightWindow = MakePart(this, Cabin, TEXT("RightWindow"), FVector(0.0f, 52.0f, 10.0f), FVector(0.72f, 0.025f, 0.62f));

    FrontLeftWheel = MakePart(this, SceneRoot, TEXT("FrontLeftWheel"), FVector(82.0f, -72.0f, -46.0f), FVector(0.38f, 0.38f, 0.19f), FRotator(90.0f, 0.0f, 0.0f));
    FrontRightWheel = MakePart(this, SceneRoot, TEXT("FrontRightWheel"), FVector(82.0f, 72.0f, -46.0f), FVector(0.38f, 0.38f, 0.19f), FRotator(90.0f, 0.0f, 0.0f));
    RearLeftWheel = MakePart(this, SceneRoot, TEXT("RearLeftWheel"), FVector(-84.0f, -72.0f, -46.0f), FVector(0.40f, 0.40f, 0.20f), FRotator(90.0f, 0.0f, 0.0f));
    RearRightWheel = MakePart(this, SceneRoot, TEXT("RearRightWheel"), FVector(-84.0f, 72.0f, -46.0f), FVector(0.40f, 0.40f, 0.20f), FRotator(90.0f, 0.0f, 0.0f));

    FrontLeftHub = MakePart(this, FrontLeftWheel, TEXT("FrontLeftHub"), FVector::ZeroVector, FVector(0.56f, 0.56f, 1.08f));
    FrontRightHub = MakePart(this, FrontRightWheel, TEXT("FrontRightHub"), FVector::ZeroVector, FVector(0.56f, 0.56f, 1.08f));
    RearLeftHub = MakePart(this, RearLeftWheel, TEXT("RearLeftHub"), FVector::ZeroVector, FVector(0.56f, 0.56f, 1.08f));
    RearRightHub = MakePart(this, RearRightWheel, TEXT("RearRightHub"), FVector::ZeroVector, FVector(0.56f, 0.56f, 1.08f));

    ChassisPlate = MakePart(this, SceneRoot, TEXT("ChassisPlate"), FVector(0.0f, 0.0f, -30.0f), FVector(2.30f, 0.77f, 0.08f));
    HydraulicFrontAnchor = MakePart(this, SceneRoot, TEXT("HydraulicFrontAnchor"), FVector(78.0f, 0.0f, -35.0f), FVector(0.13f, 0.13f, 0.40f));
    HydraulicRearAnchor = MakePart(this, SceneRoot, TEXT("HydraulicRearAnchor"), FVector(-78.0f, 0.0f, -35.0f), FVector(0.13f, 0.13f, 0.40f));

    FrontBumper = MakePart(this, Body, TEXT("FrontBumper"), FVector(140.0f, 0.0f, -2.0f), FVector(0.06f, 0.94f, 0.12f));
    RearBumper = MakePart(this, Body, TEXT("RearBumper"), FVector(-140.0f, 0.0f, -2.0f), FVector(0.06f, 0.94f, 0.12f));
    LeftChromeRail = MakePart(this, Body, TEXT("LeftChromeRail"), FVector(0.0f, -98.0f, -5.0f), FVector(2.35f, 0.025f, 0.045f));
    RightChromeRail = MakePart(this, Body, TEXT("RightChromeRail"), FVector(0.0f, 98.0f, -5.0f), FVector(2.35f, 0.025f, 0.045f));
    LeftPinstripe = MakePart(this, Body, TEXT("LeftPinstripe"), FVector(0.0f, -99.5f, 26.0f), FVector(2.18f, 0.012f, 0.018f));
    RightPinstripe = MakePart(this, Body, TEXT("RightPinstripe"), FVector(0.0f, 99.5f, 26.0f), FVector(2.18f, 0.012f, 0.018f));
    LeftSideSkirt = MakePart(this, Body, TEXT("LeftSideSkirt"), FVector(-6.0f, -89.0f, -24.0f), FVector(1.72f, 0.055f, 0.10f));
    RightSideSkirt = MakePart(this, Body, TEXT("RightSideSkirt"), FVector(-6.0f, 89.0f, -24.0f), FVector(1.72f, 0.055f, 0.10f));

    FrontLightBar = MakePart(this, Body, TEXT("FrontLightBar"), FVector(137.0f, 0.0f, 18.0f), FVector(0.035f, 0.62f, 0.055f));
    RearLightBar = MakePart(this, Body, TEXT("RearLightBar"), FVector(-137.0f, 0.0f, 16.0f), FVector(0.035f, 0.56f, 0.055f));
    LeftHeadlamp = MakePart(this, Body, TEXT("LeftHeadlamp"), FVector(139.0f, -64.0f, 15.0f), FVector(0.045f, 0.16f, 0.12f));
    RightHeadlamp = MakePart(this, Body, TEXT("RightHeadlamp"), FVector(139.0f, 64.0f, 15.0f), FVector(0.045f, 0.16f, 0.12f));
    LeftTailLamp = MakePart(this, Body, TEXT("LeftTailLamp"), FVector(-139.0f, -62.0f, 14.0f), FVector(0.045f, 0.15f, 0.12f));
    RightTailLamp = MakePart(this, Body, TEXT("RightTailLamp"), FVector(-139.0f, 62.0f, 14.0f), FVector(0.045f, 0.15f, 0.12f));

    LeftHeadlightBeam = CreateDefaultSubobject<USpotLightComponent>(TEXT("LeftHeadlightBeam"));
    LeftHeadlightBeam->SetupAttachment(SceneRoot);
    LeftHeadlightBeam->SetRelativeLocation(FVector(150.0f, -58.0f, 18.0f));
    LeftHeadlightBeam->SetRelativeRotation(FRotator(-3.0f, 0.0f, 0.0f));
    LeftHeadlightBeam->SetIntensity(14500.0f);
    LeftHeadlightBeam->SetLightColor(FLinearColor(0.72f, 0.90f, 1.0f));
    LeftHeadlightBeam->SetAttenuationRadius(2200.0f);
    LeftHeadlightBeam->SetInnerConeAngle(14.0f);
    LeftHeadlightBeam->SetOuterConeAngle(28.0f);
    LeftHeadlightBeam->SetCastShadows(true);

    RightHeadlightBeam = CreateDefaultSubobject<USpotLightComponent>(TEXT("RightHeadlightBeam"));
    RightHeadlightBeam->SetupAttachment(SceneRoot);
    RightHeadlightBeam->SetRelativeLocation(FVector(150.0f, 58.0f, 18.0f));
    RightHeadlightBeam->SetRelativeRotation(FRotator(-3.0f, 0.0f, 0.0f));
    RightHeadlightBeam->SetIntensity(14500.0f);
    RightHeadlightBeam->SetLightColor(FLinearColor(0.72f, 0.90f, 1.0f));
    RightHeadlightBeam->SetAttenuationRadius(2200.0f);
    RightHeadlightBeam->SetInnerConeAngle(14.0f);
    RightHeadlightBeam->SetOuterConeAngle(28.0f);
    RightHeadlightBeam->SetCastShadows(true);

    LeftTailGlow = CreateDefaultSubobject<UPointLightComponent>(TEXT("LeftTailGlow"));
    LeftTailGlow->SetupAttachment(SceneRoot);
    LeftTailGlow->SetRelativeLocation(FVector(-148.0f, -58.0f, 15.0f));
    LeftTailGlow->SetIntensity(1650.0f);
    LeftTailGlow->SetLightColor(FLinearColor(1.0f, 0.01f, 0.02f));
    LeftTailGlow->SetAttenuationRadius(340.0f);
    LeftTailGlow->SetCastShadows(false);

    RightTailGlow = CreateDefaultSubobject<UPointLightComponent>(TEXT("RightTailGlow"));
    RightTailGlow->SetupAttachment(SceneRoot);
    RightTailGlow->SetRelativeLocation(FVector(-148.0f, 58.0f, 15.0f));
    RightTailGlow->SetIntensity(1650.0f);
    RightTailGlow->SetLightColor(FLinearColor(1.0f, 0.01f, 0.02f));
    RightTailGlow->SetAttenuationRadius(340.0f);
    RightTailGlow->SetCastShadows(false);

    static ConstructorHelpers::FObjectFinder<UStaticMesh> RealCoupeMesh(
        TEXT("/Game/TGG/Vehicles/Level01/SM_TGG_Player_TGG01_Coupe.SM_TGG_Player_TGG01_Coupe"));

    const bool bRealCoupeLoaded = RealCoupeMesh.Succeeded();
    if (bRealCoupeLoaded)
    {
        Body->SetStaticMesh(RealCoupeMesh.Object);

        const FVector MeshSize = RealCoupeMesh.Object->GetBounds().BoxExtent * 2.0f;
        const float SafeX = FMath::Max(MeshSize.X, 1.0f);
        const float SafeY = FMath::Max(MeshSize.Y, 1.0f);
        const float SafeZ = FMath::Max(MeshSize.Z, 1.0f);
        const float UniformScale = FMath::Min(
            440.0f / SafeX,
            FMath::Min(190.0f / SafeY, 135.0f / SafeZ));

        Body->SetRelativeScale3D(FVector(UniformScale));
        Body->SetRelativeLocation(FVector(0.0f, 0.0f, -8.0f));

        for (UStaticMeshComponent* Part : {
            Hood.Get(), Trunk.Get(), Cabin.Get(), Windshield.Get(), RearGlass.Get(),
            LeftWindow.Get(), RightWindow.Get(), FrontLeftWheel.Get(), FrontRightWheel.Get(),
            RearLeftWheel.Get(), RearRightWheel.Get(), FrontLeftHub.Get(), FrontRightHub.Get(),
            RearLeftHub.Get(), RearRightHub.Get(), ChassisPlate.Get(), HydraulicFrontAnchor.Get(),
            HydraulicRearAnchor.Get(), FrontBumper.Get(), RearBumper.Get(), LeftChromeRail.Get(),
            RightChromeRail.Get(), LeftPinstripe.Get(), RightPinstripe.Get(), LeftSideSkirt.Get(),
            RightSideSkirt.Get(), FrontLightBar.Get(), RearLightBar.Get(), LeftHeadlamp.Get(),
            RightHeadlamp.Get(), LeftTailLamp.Get(), RightTailLamp.Get()
        })
        {
            if (Part)
            {
                Part->SetVisibility(false, true);
            }
        }
    }
    else
    {
        // The promoted vehicle path requires the verified imported TGG coupe.
        // Do not silently fall back to Engine BasicShapes.
        Body->SetVisibility(false, true);
    }
}

void ATGGRebootVehicle::BeginPlay()
{
    Super::BeginPlay();

    StartPoint = GetActorLocation();
    VisualBaseLocation = Body ? Body->GetRelativeLocation() : FVector::ZeroVector;

    const bool bUsingRealCoupe =
        Body && Body->GetStaticMesh() &&
        Body->GetStaticMesh()->GetPathName().Contains(TEXT("/Game/TGG/Vehicles/Level01/SM_TGG_Player_TGG01_Coupe"));

    if (!bUsingRealCoupe && Body)
    {
        Body->SetVisibility(false, true);
    }
    else if (bUsingRealCoupe && Body)
    {
        UMaterialInterface* ClearCoatParent = LoadObject<UMaterialInterface>(
            nullptr, TEXT("/InterchangeAssets/gltf/M_ClearCoat.M_ClearCoat"));
        UMaterialInterface* DefaultPBRParent = LoadObject<UMaterialInterface>(
            nullptr, TEXT("/InterchangeAssets/gltf/M_Default.M_Default"));
        UMaterialInterface* TransmissionParent = LoadObject<UMaterialInterface>(
            nullptr, TEXT("/InterchangeAssets/gltf/M_Transmission.M_Transmission"));

        const uint32 Palette = GetUniqueID() % 4u;
        FLinearColor PaintColor;
        switch (Palette)
        {
            case 0u:
                PaintColor = FLinearColor(0.015f, 0.16f, 0.31f, 1.0f);
                break;
            case 1u:
                PaintColor = FLinearColor(0.38f, 0.012f, 0.12f, 1.0f);
                break;
            case 2u:
                PaintColor = FLinearColor(0.035f, 0.08f, 0.38f, 1.0f);
                break;
            default:
                PaintColor = FLinearColor(0.025f, 0.24f, 0.105f, 1.0f);
                break;
        }

        UMaterialInstanceDynamic* PaintMID = MakePBRMaterial(
            this, ClearCoatParent, PaintColor, 0.62f, 0.20f, 0.85f);
        if (PaintMID)
        {
            PaintMID->SetScalarParameterValue(TEXT("ClearCoatFactor"), 1.0f);
            PaintMID->SetScalarParameterValue(TEXT("ClearCoatRoughnessFactor"), 0.075f);
            PaintMID->SetScalarParameterValue(TEXT("IridescenceFactor"), 0.055f);
            PaintMID->SetScalarParameterValue(TEXT("IridescenceThicknessMinimum"), 180.0f);
            PaintMID->SetScalarParameterValue(TEXT("IridescenceThicknessMaximum"), 420.0f);
            PaintMID->SetScalarParameterValue(TEXT("AnisotropyStrength"), 0.12f);
            PaintMID->SetScalarParameterValue(TEXT("AnisotropyRotation"), 0.18f);
        }

        UMaterialInstanceDynamic* GlassMID = MakePBRMaterial(
            this,
            TransmissionParent,
            FLinearColor(0.018f, 0.040f, 0.075f, 1.0f),
            0.0f,
            0.075f,
            0.92f);
        if (GlassMID)
        {
            GlassMID->SetScalarParameterValue(TEXT("TransmissionFactor"), 0.78f);
            GlassMID->SetScalarParameterValue(TEXT("IOR"), 1.48f);
            GlassMID->SetScalarParameterValue(TEXT("RefractionDepth"), 1.0f);
        }

        UMaterialInstanceDynamic* RubberMID = MakePBRMaterial(
            this,
            DefaultPBRParent,
            FLinearColor(0.006f, 0.007f, 0.009f, 1.0f),
            0.0f,
            0.88f,
            0.20f);

        UMaterialInstanceDynamic* WheelMID = MakePBRMaterial(
            this,
            DefaultPBRParent,
            FLinearColor(0.21f, 0.24f, 0.29f, 1.0f),
            1.0f,
            0.12f,
            0.95f);

        UMaterialInstanceDynamic* BrakeMID = MakePBRMaterial(
            this,
            DefaultPBRParent,
            FLinearColor(0.14f, 0.15f, 0.17f, 1.0f),
            0.92f,
            0.30f,
            0.75f);

        UMaterialInstanceDynamic* HeadlampMID = MakePBRMaterial(
            this,
            DefaultPBRParent,
            FLinearColor(0.32f, 0.72f, 1.0f, 1.0f),
            0.0f,
            0.10f,
            0.92f,
            FLinearColor(0.22f, 0.78f, 1.0f, 1.0f),
            6.0f);

        UMaterialInstanceDynamic* TaillampMID = MakePBRMaterial(
            this,
            DefaultPBRParent,
            FLinearColor(0.75f, 0.008f, 0.018f, 1.0f),
            0.0f,
            0.16f,
            0.80f,
            FLinearColor(1.0f, 0.012f, 0.025f, 1.0f),
            7.5f);

        UMaterialInstanceDynamic* ChromeMID = MakePBRMaterial(
            this,
            DefaultPBRParent,
            FLinearColor(0.74f, 0.80f, 0.90f, 1.0f),
            1.0f,
            0.035f,
            1.0f);

        ApplySlot(Body, 0, PaintMID);
        ApplySlot(Body, 1, GlassMID);
        ApplySlot(Body, 2, RubberMID);
        ApplySlot(Body, 3, WheelMID);
        ApplySlot(Body, 4, BrakeMID);
        ApplySlot(Body, 5, HeadlampMID);
        ApplySlot(Body, 6, TaillampMID);
        ApplySlot(Body, 7, ChromeMID);
    }

    if (EndPoint.IsNearlyZero())
    {
        EndPoint = StartPoint + FVector(1600.0f, 0.0f, 0.0f);
    }
}

void ATGGRebootVehicle::ConfigureRoute(const FVector& InEndPoint, float InSpeed)
{
    StartPoint = GetActorLocation();
    EndPoint = InEndPoint;
    MoveSpeed = FMath::Max(80.0f, InSpeed);
}

void ATGGRebootVehicle::Tick(float DeltaSeconds)
{
    Super::Tick(DeltaSeconds);

    const FVector Target = bTowardEnd ? EndPoint : StartPoint;
    const FVector Delta = Target - GetActorLocation();

    if (Delta.SizeSquared() <= FMath::Square(100.0f))
    {
        bTowardEnd = !bTowardEnd;
        return;
    }

    const FVector Direction = Delta.GetSafeNormal();
    AddActorWorldOffset(Direction * MoveSpeed * DeltaSeconds, false);
    SetActorRotation(FRotator(0.0f, Direction.Rotation().Yaw, 0.0f));

    WheelSpinDegrees = FMath::Fmod(WheelSpinDegrees + MoveSpeed * DeltaSeconds * 0.72f, 360.0f);
    const FRotator WheelRotation(90.0f, WheelSpinDegrees, 0.0f);
    FrontLeftWheel->SetRelativeRotation(WheelRotation);
    FrontRightWheel->SetRelativeRotation(WheelRotation);
    RearLeftWheel->SetRelativeRotation(WheelRotation);
    RearRightWheel->SetRelativeRotation(WheelRotation);

    SuspensionPhase += DeltaSeconds * 2.0f;
    const float RideOffset = FMath::Sin(SuspensionPhase) * 1.6f;
    if (Body)
    {
        Body->SetRelativeLocation(VisualBaseLocation + FVector(0.0f, 0.0f, RideOffset));
    }
}
