#include "TGGRebootNPC.h"
#include "Engine/StaticMesh.h"

#include "Components/StaticMeshComponent.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Materials/MaterialInterface.h"
#include "UObject/ConstructorHelpers.h"

ATGGRebootNPC::ATGGRebootNPC()
{
    PrimaryActorTick.bCanEverTick = true;

    Visual = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("Visual"));
    SetRootComponent(Visual);
    Visual->SetMobility(EComponentMobility::Movable);
    Visual->SetCollisionProfileName(TEXT("BlockAll"));
    Visual->SetRelativeScale3D(FVector(0.30f, 0.26f, 0.62f));

    HeadVisual = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("HeadVisual"));
    HeadVisual->SetupAttachment(Visual);
    HeadVisual->SetCollisionEnabled(ECollisionEnabled::NoCollision);
    HeadVisual->SetRelativeLocation(FVector(0.0f, 0.0f, 78.0f));
    HeadVisual->SetRelativeScale3D(FVector(0.50f, 0.56f, 0.40f));

    LeftArmVisual = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("LeftArmVisual"));
    LeftArmVisual->SetupAttachment(Visual);
    LeftArmVisual->SetCollisionEnabled(ECollisionEnabled::NoCollision);
    LeftArmVisual->SetRelativeLocation(FVector(0.0f, -70.0f, 8.0f));
    LeftArmVisual->SetRelativeScale3D(FVector(0.24f, 0.24f, 0.60f));

    RightArmVisual = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("RightArmVisual"));
    RightArmVisual->SetupAttachment(Visual);
    RightArmVisual->SetCollisionEnabled(ECollisionEnabled::NoCollision);
    RightArmVisual->SetRelativeLocation(FVector(0.0f, 70.0f, 8.0f));
    RightArmVisual->SetRelativeScale3D(FVector(0.24f, 0.24f, 0.60f));

    LeftLegVisual = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("LeftLegVisual"));
    LeftLegVisual->SetupAttachment(Visual);
    LeftLegVisual->SetCollisionEnabled(ECollisionEnabled::NoCollision);
    LeftLegVisual->SetRelativeLocation(FVector(0.0f, -27.0f, -82.0f));
    LeftLegVisual->SetRelativeScale3D(FVector(0.27f, 0.27f, 0.70f));

    RightLegVisual = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("RightLegVisual"));
    RightLegVisual->SetupAttachment(Visual);
    RightLegVisual->SetCollisionEnabled(ECollisionEnabled::NoCollision);
    RightLegVisual->SetRelativeLocation(FVector(0.0f, 27.0f, -82.0f));
    RightLegVisual->SetRelativeScale3D(FVector(0.27f, 0.27f, 0.70f));

    JacketShell = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("JacketShell"));
    JacketShell->SetupAttachment(Visual);
    JacketShell->SetCollisionEnabled(ECollisionEnabled::NoCollision);
    JacketShell->SetRelativeLocation(FVector(0.0f, 0.0f, 6.0f));
    JacketShell->SetRelativeScale3D(FVector(1.18f, 1.18f, 0.90f));

    WaistBand = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("WaistBand"));
    WaistBand->SetupAttachment(Visual);
    WaistBand->SetCollisionEnabled(ECollisionEnabled::NoCollision);
    WaistBand->SetRelativeLocation(FVector(0.0f, 0.0f, -49.0f));
    WaistBand->SetRelativeScale3D(FVector(0.88f, 0.96f, 0.09f));

    AccentStrip = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("AccentStrip"));
    AccentStrip->SetupAttachment(Visual);
    AccentStrip->SetCollisionEnabled(ECollisionEnabled::NoCollision);
    AccentStrip->SetRelativeLocation(FVector(31.0f, 0.0f, 16.0f));
    AccentStrip->SetRelativeScale3D(FVector(0.08f, 0.92f, 0.42f));

    static ConstructorHelpers::FObjectFinder<UStaticMesh> CylinderMesh(TEXT("/Engine/BasicShapes/Cylinder.Cylinder"));
    if (CylinderMesh.Succeeded())
    {
        Visual->SetStaticMesh(CylinderMesh.Object);
        LeftArmVisual->SetStaticMesh(CylinderMesh.Object);
        RightArmVisual->SetStaticMesh(CylinderMesh.Object);
        LeftLegVisual->SetStaticMesh(CylinderMesh.Object);
        RightLegVisual->SetStaticMesh(CylinderMesh.Object);
        JacketShell->SetStaticMesh(CylinderMesh.Object);
    }

    static ConstructorHelpers::FObjectFinder<UStaticMesh> SphereMesh(TEXT("/Engine/BasicShapes/Sphere.Sphere"));
    if (SphereMesh.Succeeded())
    {
        HeadVisual->SetStaticMesh(SphereMesh.Object);
    }

    static ConstructorHelpers::FObjectFinder<UStaticMesh> CubeMesh(TEXT("/Engine/BasicShapes/Cube.Cube"));
    if (CubeMesh.Succeeded())
    {
        WaistBand->SetStaticMesh(CubeMesh.Object);
        AccentStrip->SetStaticMesh(CubeMesh.Object);
    }
}

void ATGGRebootNPC::BeginPlay()
{
    Super::BeginPlay();
    StartPoint = GetActorLocation();

    UMaterialInterface* BasicMaterial = LoadObject<UMaterialInterface>(
        nullptr, TEXT("/Engine/BasicShapes/BasicShapeMaterial.BasicShapeMaterial"));
    if (BasicMaterial)
    {
        UMaterialInstanceDynamic* OutfitMaterial = UMaterialInstanceDynamic::Create(BasicMaterial, this);
        UMaterialInstanceDynamic* SkinMaterial = UMaterialInstanceDynamic::Create(BasicMaterial, this);
        UMaterialInstanceDynamic* LimbMaterial = UMaterialInstanceDynamic::Create(BasicMaterial, this);
        UMaterialInstanceDynamic* JacketMaterial = UMaterialInstanceDynamic::Create(BasicMaterial, this);
        UMaterialInstanceDynamic* AccentMaterial = UMaterialInstanceDynamic::Create(BasicMaterial, this);

        const bool bCyan = (GetUniqueID() & 1) == 0;
        if (OutfitMaterial)
        {
            OutfitMaterial->SetVectorParameterValue(
                TEXT("Color"),
                bCyan ? FLinearColor(0.03f, 0.32f, 0.46f, 1.0f)
                      : FLinearColor(0.42f, 0.03f, 0.23f, 1.0f));
            Visual->SetMaterial(0, OutfitMaterial);
        }
        if (SkinMaterial)
        {
            SkinMaterial->SetVectorParameterValue(TEXT("Color"), FLinearColor(0.42f, 0.31f, 0.25f, 1.0f));
            HeadVisual->SetMaterial(0, SkinMaterial);
        }
        if (LimbMaterial)
        {
            LimbMaterial->SetVectorParameterValue(TEXT("Color"), FLinearColor(0.025f, 0.035f, 0.055f, 1.0f));
            LeftArmVisual->SetMaterial(0, LimbMaterial);
            RightArmVisual->SetMaterial(0, LimbMaterial);
            LeftLegVisual->SetMaterial(0, LimbMaterial);
            RightLegVisual->SetMaterial(0, LimbMaterial);
            WaistBand->SetMaterial(0, LimbMaterial);
        }
        if (JacketMaterial)
        {
            JacketMaterial->SetVectorParameterValue(
                TEXT("Color"),
                bCyan ? FLinearColor(0.025f, 0.19f, 0.28f, 1.0f)
                      : FLinearColor(0.25f, 0.025f, 0.15f, 1.0f));
            JacketShell->SetMaterial(0, JacketMaterial);
        }
        if (AccentMaterial)
        {
            AccentMaterial->SetVectorParameterValue(
                TEXT("Color"),
                bCyan ? FLinearColor(0.03f, 0.72f, 0.90f, 1.0f)
                      : FLinearColor(0.88f, 0.04f, 0.42f, 1.0f));
            AccentStrip->SetMaterial(0, AccentMaterial);
        }
    }

    if (EndPoint.IsNearlyZero())
    {
        EndPoint = StartPoint + FVector(0.0f, 800.0f, 0.0f);
    }
}

void ATGGRebootNPC::ConfigureRoute(const FVector& InEndPoint, float InSpeed)
{
    StartPoint = GetActorLocation();
    EndPoint = InEndPoint;
    MoveSpeed = FMath::Max(20.0f, InSpeed);
}

void ATGGRebootNPC::Tick(float DeltaSeconds)
{
    Super::Tick(DeltaSeconds);

    const FVector Target = bTowardEnd ? EndPoint : StartPoint;
    const FVector Delta = Target - GetActorLocation();

    if (Delta.SizeSquared() <= FMath::Square(55.0f))
    {
        bTowardEnd = !bTowardEnd;
        return;
    }

    const FVector Direction = Delta.GetSafeNormal();
    AddActorWorldOffset(Direction * MoveSpeed * DeltaSeconds, true);
    SetActorRotation(FRotator(0.0f, Direction.Rotation().Yaw, 0.0f));

    const float Swing = FMath::Sin(GetGameTimeSinceCreation() * 6.0f) * 22.0f;
    LeftArmVisual->SetRelativeRotation(FRotator(Swing, 0.0f, 0.0f));
    RightArmVisual->SetRelativeRotation(FRotator(-Swing, 0.0f, 0.0f));
    LeftLegVisual->SetRelativeRotation(FRotator(-Swing * 0.65f, 0.0f, 0.0f));
    RightLegVisual->SetRelativeRotation(FRotator(Swing * 0.65f, 0.0f, 0.0f));
}
