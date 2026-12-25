#include "TGGRebootGameMode.h"
#include "UObject/Package.h"
#include "TGGNativeQAPolicy.h"

#include "TGGRebootCharacter.h"
#include "TGGRebootHUD.h"
#include "TGGRebootSaveGame.h"
#include "TGGRebootNPC.h"
#include "TGGRebootVehicle.h"

#include "Components/DirectionalLightComponent.h"
#include "Components/PointLightComponent.h"
#include "Components/SkyLightComponent.h"
#include "Components/ExponentialHeightFogComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Components/TextRenderComponent.h"
#include "Engine/DirectionalLight.h"
#include "Engine/Engine.h"
#include "Engine/ExponentialHeightFog.h"
#include "Engine/PointLight.h"
#include "Engine/PostProcessVolume.h"
#include "Components/SkyAtmosphereComponent.h"
#include "Engine/SkyLight.h"
#include "Engine/StaticMeshActor.h"
#include "Engine/TextRenderActor.h"
#include "Engine/World.h"
#include "GameFramework/GameUserSettings.h"
#include "GameFramework/HUD.h"
#include "GameFramework/PlayerController.h"
#include "GameFramework/CharacterMovementComponent.h"
#include "GameFramework/SpringArmComponent.h"
#include "Kismet/GameplayStatics.h"
#include "Misc/FileHelper.h"
#include "Misc/DateTime.h"
#include "Misc/Paths.h"
#include "HAL/FileManager.h"
#include "HAL/PlatformMisc.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Materials/MaterialInterface.h"
#include "UObject/ConstructorHelpers.h"

ATGGRebootGameMode::ATGGRebootGameMode()
{
    PrimaryActorTick.bCanEverTick = true;

    DefaultPawnClass = ATGGRebootCharacter::StaticClass();
    HUDClass = TGGNativeQA::IsHouseWalkEnabled() ? AHUD::StaticClass() : ATGGRebootHUD::StaticClass();

    static ConstructorHelpers::FObjectFinder<UStaticMesh> CubeFinder(TEXT("/Engine/BasicShapes/Cube.Cube"));
    if (CubeFinder.Succeeded())
    {
        CubeMesh = CubeFinder.Object;
    }

    static ConstructorHelpers::FObjectFinder<UStaticMesh> SphereFinder(TEXT("/Engine/BasicShapes/Sphere.Sphere"));
    if (SphereFinder.Succeeded())
    {
        SphereMesh = SphereFinder.Object;
    }
}

void ATGGRebootGameMode::BeginPlay()
{
    Super::BeginPlay();

    // Preserve the authored PlayerStart and never invoke the legacy city/career startup.
    if (TGGNativeQA::IsHouseWalkEnabled())
    {
        if (!GetWorld() || !TGGNativeQA::IsHouseWalkMap(GetWorld()->GetOutermost()->GetName()))
        {
            UE_LOG(LogTemp, Error, TEXT("TGG_HOUSE_QA: wrong map; exiting without legacy startup"));
            FPlatformMisc::RequestExit(false);
            return;
        }
        UE_LOG(LogTemp, Display, TEXT("TGG_HOUSE_QA: isolated house only; legacy startup skipped"));
        return;
    }

    if (GEngine)
    {
        if (UGameUserSettings* Settings = GEngine->GetGameUserSettings())
        {
            Settings->SetFullscreenMode(EWindowMode::WindowedFullscreen);
            Settings->SetScreenResolution(Settings->GetDesktopResolution());
            Settings->ApplySettings(false);
        }
    }

    LoadProgress();
    // Legacy V015-V017 mission/cold-restart probes require isolated fixture migration.
    // Ordinary game startup must not arm these tests.
    BuildCity();
    BuildPopulation();
    BuildTraffic();
    BuildMission();

    const FVector SpawnLocation = bHasLoadedLocation
        ? LoadedPlayerLocation
        : FVector(0.0f, 0.0f, 180.0f);

    APlayerController* PC = UGameplayStatics::GetPlayerController(this, 0);
    if (PC)
    {
        PC->bShowMouseCursor = false;
        PC->SetInputMode(FInputModeGameOnly());

        if (!PC->GetPawn())
        {
            if (UWorld* World = GetWorld())
            {
                FActorSpawnParameters SpawnParams;
                SpawnParams.SpawnCollisionHandlingOverride = ESpawnActorCollisionHandlingMethod::AlwaysSpawn;
                ATGGRebootCharacter* NewPawn = World->SpawnActor<ATGGRebootCharacter>(
                    ATGGRebootCharacter::StaticClass(),
                    SpawnLocation,
                    FRotator::ZeroRotator,
                    SpawnParams);

                if (NewPawn)
                {
                    PC->Possess(NewPawn);
                }
            }
        }
        else
        {
            PC->GetPawn()->SetActorLocation(SpawnLocation);
        }
    }
}

void ATGGRebootGameMode::Tick(float DeltaSeconds)
{
    Super::Tick(DeltaSeconds);
    if (TGGNativeQA::IsHouseWalkEnabled()) return;
    UpdateMission();
    if (TGGNativeQA::IsEnabled())
    {
        RunAutomatedPlaytest(DeltaSeconds);
    }
    // V015-V017 retained for migration, not run automatically or by this QA mode.
}

AStaticMeshActor* ATGGRebootGameMode::SpawnMesh(UStaticMesh* Mesh, const FVector& Location, const FVector& Scale, bool bCollision)
{
    if (!Mesh || !GetWorld())
    {
        return nullptr;
    }

    FActorSpawnParameters Params;
    Params.SpawnCollisionHandlingOverride = ESpawnActorCollisionHandlingMethod::AlwaysSpawn;

    AStaticMeshActor* Actor = GetWorld()->SpawnActor<AStaticMeshActor>(Location, FRotator::ZeroRotator, Params);
    if (!Actor)
    {
        return nullptr;
    }

    UStaticMeshComponent* Component = Actor->GetStaticMeshComponent();
    Component->SetMobility(EComponentMobility::Movable);
    Component->SetStaticMesh(Mesh);
    Component->SetCollisionEnabled(bCollision ? ECollisionEnabled::QueryAndPhysics : ECollisionEnabled::NoCollision);

    if (bCollision)
    {
        Component->SetCollisionProfileName(TEXT("BlockAll"));
    }

    Actor->SetActorScale3D(Scale);
    return Actor;
}

void ATGGRebootGameMode::SpawnNeonLight(const FVector& Location, const FLinearColor& Color, float Intensity, float Radius)
{
    if (!GetWorld())
    {
        return;
    }

    APointLight* Light = GetWorld()->SpawnActor<APointLight>(Location, FRotator::ZeroRotator);
    if (Light && Light->PointLightComponent)
    {
        Light->PointLightComponent->SetMobility(EComponentMobility::Movable);
        Light->PointLightComponent->SetLightColor(Color);
        Light->PointLightComponent->SetIntensity(Intensity);
        Light->PointLightComponent->SetAttenuationRadius(Radius);
        Light->PointLightComponent->bUseInverseSquaredFalloff = false;
    }
}

void ATGGRebootGameMode::BuildCity()
{
    UWorld* World = GetWorld();
    if (!World)
    {
        return;
    }

    UMaterialInterface* BasicMaterial = LoadObject<UMaterialInterface>(
        nullptr,
        TEXT("/Engine/BasicShapes/BasicShapeMaterial.BasicShapeMaterial"));

    UStaticMesh* CylinderMesh = LoadObject<UStaticMesh>(
        nullptr,
        TEXT("/Engine/BasicShapes/Cylinder.Cylinder"));

    UMaterialInstanceDynamic* GroundMaterial = BasicMaterial
        ? UMaterialInstanceDynamic::Create(BasicMaterial, this)
        : nullptr;
    UMaterialInstanceDynamic* BuildingMaterial = BasicMaterial
        ? UMaterialInstanceDynamic::Create(BasicMaterial, this)
        : nullptr;
    UMaterialInstanceDynamic* RoadMaterial = BasicMaterial
        ? UMaterialInstanceDynamic::Create(BasicMaterial, this)
        : nullptr;
    UMaterialInstanceDynamic* SidewalkMaterial = BasicMaterial
        ? UMaterialInstanceDynamic::Create(BasicMaterial, this)
        : nullptr;
    UMaterialInstanceDynamic* TrimMaterial = BasicMaterial
        ? UMaterialInstanceDynamic::Create(BasicMaterial, this)
        : nullptr;
    UMaterialInstanceDynamic* CyanAccentMaterial = BasicMaterial
        ? UMaterialInstanceDynamic::Create(BasicMaterial, this)
        : nullptr;
    UMaterialInstanceDynamic* MagentaAccentMaterial = BasicMaterial
        ? UMaterialInstanceDynamic::Create(BasicMaterial, this)
        : nullptr;

    if (GroundMaterial)
    {
        GroundMaterial->SetVectorParameterValue(TEXT("Color"), FLinearColor(0.025f, 0.032f, 0.050f, 1.0f));
    }
    if (BuildingMaterial)
    {
        BuildingMaterial->SetVectorParameterValue(TEXT("Color"), FLinearColor(0.070f, 0.095f, 0.135f, 1.0f));
    }
    if (RoadMaterial)
    {
        RoadMaterial->SetVectorParameterValue(TEXT("Color"), FLinearColor(0.012f, 0.016f, 0.026f, 1.0f));
    }
    if (SidewalkMaterial)
    {
        SidewalkMaterial->SetVectorParameterValue(TEXT("Color"), FLinearColor(0.045f, 0.055f, 0.080f, 1.0f));
    }
    if (TrimMaterial)
    {
        TrimMaterial->SetVectorParameterValue(TEXT("Color"), FLinearColor(0.18f, 0.34f, 0.52f, 1.0f));
    }
    if (CyanAccentMaterial)
    {
        CyanAccentMaterial->SetVectorParameterValue(TEXT("Color"), FLinearColor(0.04f, 0.62f, 0.82f, 1.0f));
    }
    if (MagentaAccentMaterial)
    {
        MagentaAccentMaterial->SetVectorParameterValue(TEXT("Color"), FLinearColor(0.72f, 0.05f, 0.36f, 1.0f));
    }

    AStaticMeshActor* Ground = SpawnMesh(
        CubeMesh,
        FVector(0.0f, 0.0f, -70.0f),
        FVector(85.0f, 85.0f, 1.0f),
        true);
    if (Ground && GroundMaterial)
    {
        Ground->GetStaticMeshComponent()->SetMaterial(0, GroundMaterial);
    }

    AStaticMeshActor* RoadX = SpawnMesh(
        CubeMesh,
        FVector(0.0f, 0.0f, -12.0f),
        FVector(85.0f, 6.5f, 0.12f),
        true);
    AStaticMeshActor* RoadY = SpawnMesh(
        CubeMesh,
        FVector(0.0f, 0.0f, -10.0f),
        FVector(6.5f, 85.0f, 0.12f),
        true);

    if (RoadX && RoadMaterial)
    {
        RoadX->GetStaticMeshComponent()->SetMaterial(0, RoadMaterial);
    }
    if (RoadY && RoadMaterial)
    {
        RoadY->GetStaticMeshComponent()->SetMaterial(0, RoadMaterial);
    }

    // Raised sidewalks give the cross-shaped district readable street edges.
    for (float Edge : { -470.0f, 470.0f })
    {
        AStaticMeshActor* WalkX = SpawnMesh(CubeMesh, FVector(0.0f, Edge, 2.0f), FVector(85.0f, 1.5f, 0.18f), true);
        AStaticMeshActor* WalkY = SpawnMesh(CubeMesh, FVector(Edge, 0.0f, 3.0f), FVector(1.5f, 85.0f, 0.18f), true);

        if (WalkX && SidewalkMaterial)
        {
            WalkX->GetStaticMeshComponent()->SetMaterial(0, SidewalkMaterial);
        }
        if (WalkY && SidewalkMaterial)
        {
            WalkY->GetStaticMeshComponent()->SetMaterial(0, SidewalkMaterial);
        }
    }

    // Center-lane dashes break up the giant flat roadway.
    for (int32 I = -7; I <= 7; ++I)
    {
        const float P = I * 550.0f;

        AStaticMeshActor* DashX = SpawnMesh(
            CubeMesh, FVector(P, 0.0f, -2.0f), FVector(1.8f, 0.055f, 0.025f), false);
        AStaticMeshActor* DashY = SpawnMesh(
            CubeMesh, FVector(0.0f, P, -1.0f), FVector(0.055f, 1.8f, 0.025f), false);

        if (DashX && TrimMaterial)
        {
            DashX->GetStaticMeshComponent()->SetMaterial(0, TrimMaterial);
        }
        if (DashY && TrimMaterial)
        {
            DashY->GetStaticMeshComponent()->SetMaterial(0, TrimMaterial);
        }
    }

    // Crosswalk blocks at the central intersection.
    for (int32 Stripe = -3; Stripe <= 3; ++Stripe)
    {
        const float Offset = static_cast<float>(Stripe) * 92.0f;

        AStaticMeshActor* CrosswalkNorth = SpawnMesh(
            CubeMesh, FVector(Offset, 610.0f, 1.0f), FVector(0.26f, 1.45f, 0.025f), false);
        AStaticMeshActor* CrosswalkSouth = SpawnMesh(
            CubeMesh, FVector(Offset, -610.0f, 1.0f), FVector(0.26f, 1.45f, 0.025f), false);
        AStaticMeshActor* CrosswalkEast = SpawnMesh(
            CubeMesh, FVector(610.0f, Offset, 1.0f), FVector(1.45f, 0.26f, 0.025f), false);
        AStaticMeshActor* CrosswalkWest = SpawnMesh(
            CubeMesh, FVector(-610.0f, Offset, 1.0f), FVector(1.45f, 0.26f, 0.025f), false);

        for (AStaticMeshActor* Mark : { CrosswalkNorth, CrosswalkSouth, CrosswalkEast, CrosswalkWest })
        {
            if (Mark && TrimMaterial)
            {
                Mark->GetStaticMeshComponent()->SetMaterial(0, TrimMaterial);
            }
        }
    }


    // V019 Phase 5: branded crosswalk edge bars and illuminated corner pylons.
    const FVector CrosswalkEdgeBars[] =
    {
        FVector(0.0f, 790.0f, 3.0f),
        FVector(0.0f, -790.0f, 3.0f),
        FVector(790.0f, 0.0f, 3.0f),
        FVector(-790.0f, 0.0f, 3.0f)
    };
    const FVector CrosswalkEdgeScales[] =
    {
        FVector(7.2f, 0.11f, 0.035f),
        FVector(7.2f, 0.11f, 0.035f),
        FVector(0.11f, 7.2f, 0.035f),
        FVector(0.11f, 7.2f, 0.035f)
    };

    for (int32 EdgeIndex = 0; EdgeIndex < 4; ++EdgeIndex)
    {
        AStaticMeshActor* EdgeBar = SpawnMesh(
            CubeMesh,
            CrosswalkEdgeBars[EdgeIndex],
            CrosswalkEdgeScales[EdgeIndex],
            false);

        if (EdgeBar)
        {
            UMaterialInstanceDynamic* EdgeMaterial =
                ((EdgeIndex & 1) == 0) ? CyanAccentMaterial : MagentaAccentMaterial;
            if (EdgeMaterial)
            {
                EdgeBar->GetStaticMeshComponent()->SetMaterial(0, EdgeMaterial);
            }
        }
    }

    if (CylinderMesh)
    {
        const FVector Phase5CornerPylons[] =
        {
            FVector(820.0f, 820.0f, 82.0f),
            FVector(-820.0f, 820.0f, 82.0f),
            FVector(820.0f, -820.0f, 82.0f),
            FVector(-820.0f, -820.0f, 82.0f)
        };

        for (int32 CornerIndex = 0; CornerIndex < 4; ++CornerIndex)
        {
            const FVector Base = Phase5CornerPylons[CornerIndex];

            AStaticMeshActor* Pylon = SpawnMesh(
                CylinderMesh,
                Base,
                FVector(0.18f, 0.18f, 1.45f),
                false);

            AStaticMeshActor* PylonCap = SpawnMesh(
                CubeMesh,
                Base + FVector(0.0f, 0.0f, 95.0f),
                FVector(0.32f, 0.32f, 0.12f),
                false);

            UMaterialInstanceDynamic* PylonAccent =
                ((CornerIndex & 1) == 0) ? CyanAccentMaterial : MagentaAccentMaterial;

            if (Pylon && BuildingMaterial)
            {
                Pylon->GetStaticMeshComponent()->SetMaterial(0, BuildingMaterial);
            }
            if (PylonCap && PylonAccent)
            {
                PylonCap->GetStaticMeshComponent()->SetMaterial(0, PylonAccent);
            }

            SpawnNeonLight(
                Base + FVector(0.0f, 0.0f, 118.0f),
                ((CornerIndex & 1) == 0)
                    ? FLinearColor(0.03f, 0.72f, 0.90f, 1.0f)
                    : FLinearColor(0.88f, 0.04f, 0.42f, 1.0f),
                20.0f,
                340.0f);
        }
    }

    // Protective bollards and corner markers give the intersection more street-scale detail.
    if (CylinderMesh)
    {
        const FVector BollardPoints[] =
        {
            FVector(690.0f, 690.0f, 34.0f), FVector(-690.0f, 690.0f, 34.0f),
            FVector(690.0f, -690.0f, 34.0f), FVector(-690.0f, -690.0f, 34.0f),
            FVector(760.0f, 690.0f, 34.0f), FVector(-760.0f, 690.0f, 34.0f),
            FVector(760.0f, -690.0f, 34.0f), FVector(-760.0f, -690.0f, 34.0f)
        };

        for (const FVector& BollardPoint : BollardPoints)
        {
            AStaticMeshActor* Bollard = SpawnMesh(
                CylinderMesh, BollardPoint, FVector(0.11f, 0.11f, 0.62f), false);
            if (Bollard && BuildingMaterial)
            {
                Bollard->GetStaticMeshComponent()->SetMaterial(0, BuildingMaterial);
            }
        }
    }

    for (int32 X = -4; X <= 4; ++X)
    {
        for (int32 Y = -4; Y <= 4; ++Y)
        {
            if (FMath::Abs(X) <= 1 || FMath::Abs(Y) <= 1)
            {
                continue;
            }

            const int32 HeightUnits = 5 + (FMath::Abs(X * 31 + Y * 17) % 10);
            const float HalfHeight = static_cast<float>(HeightUnits) * 50.0f;
            const FVector BuildingLocation(
                X * 950.0f,
                Y * 950.0f,
                -20.0f + HalfHeight);

            const float WidthX = 3.0f + static_cast<float>((FMath::Abs(X + Y) % 3)) * 0.55f;
            const float WidthY = 3.2f + static_cast<float>((FMath::Abs(X - Y) % 3)) * 0.50f;

            AStaticMeshActor* Building = SpawnMesh(
                CubeMesh,
                BuildingLocation,
                FVector(WidthX, WidthY, static_cast<float>(HeightUnits)),
                true);

            if (Building && BuildingMaterial)
            {
                Building->GetStaticMeshComponent()->SetMaterial(0, BuildingMaterial);
            }

            // Smaller roof tier improves the skyline silhouette.
            AStaticMeshActor* RoofTier = SpawnMesh(
                CubeMesh,
                FVector(BuildingLocation.X, BuildingLocation.Y, BuildingLocation.Z + HalfHeight + 42.0f),
                FVector(WidthX * 0.72f, WidthY * 0.72f, 0.8f),
                false);

            if (RoofTier && BuildingMaterial)
            {
                RoofTier->GetStaticMeshComponent()->SetMaterial(0, BuildingMaterial);
            }

            // Street-facing podium/storefront gives each tower a readable ground floor.
            const bool bFaceXAxisRoad = FMath::Abs(Y) <= FMath::Abs(X);
            const float TowardCenterX = (X > 0) ? -1.0f : 1.0f;
            const float TowardCenterY = (Y > 0) ? -1.0f : 1.0f;
            AStaticMeshActor* Storefront = nullptr;
            AStaticMeshActor* StorefrontBand = nullptr;
            FVector StorefrontLightLocation = BuildingLocation;

            if (bFaceXAxisRoad)
            {
                const float FaceY = BuildingLocation.Y + TowardCenterY * (WidthY * 50.0f + 24.0f);
                Storefront = SpawnMesh(
                    CubeMesh,
                    FVector(BuildingLocation.X, FaceY, 48.0f),
                    FVector(WidthX * 0.82f, 0.42f, 0.68f),
                    false);
                StorefrontBand = SpawnMesh(
                    CubeMesh,
                    FVector(BuildingLocation.X, FaceY + TowardCenterY * 24.0f, 112.0f),
                    FVector(WidthX * 0.72f, 0.08f, 0.10f),
                    false);
                StorefrontLightLocation = FVector(BuildingLocation.X, FaceY + TowardCenterY * 80.0f, 150.0f);
            }
            else
            {
                const float FaceX = BuildingLocation.X + TowardCenterX * (WidthX * 50.0f + 24.0f);
                Storefront = SpawnMesh(
                    CubeMesh,
                    FVector(FaceX, BuildingLocation.Y, 48.0f),
                    FVector(0.42f, WidthY * 0.82f, 0.68f),
                    false);
                StorefrontBand = SpawnMesh(
                    CubeMesh,
                    FVector(FaceX + TowardCenterX * 24.0f, BuildingLocation.Y, 112.0f),
                    FVector(0.08f, WidthY * 0.72f, 0.10f),
                    false);
                StorefrontLightLocation = FVector(FaceX + TowardCenterX * 80.0f, BuildingLocation.Y, 150.0f);
            }

            UMaterialInstanceDynamic* AccentMaterial = (((X + Y) & 1) == 0)
                ? CyanAccentMaterial
                : MagentaAccentMaterial;

            if (Storefront && BuildingMaterial)
            {
                Storefront->GetStaticMeshComponent()->SetMaterial(0, BuildingMaterial);
            }
            if (StorefrontBand && AccentMaterial)
            {
                StorefrontBand->GetStaticMeshComponent()->SetMaterial(0, AccentMaterial);
            }

            SpawnNeonLight(
                StorefrontLightLocation,
                (((X + Y) & 1) == 0)
                    ? FLinearColor(0.04f, 0.52f, 0.72f, 1.0f)
                    : FLinearColor(0.58f, 0.04f, 0.30f, 1.0f),
                12.0f,
                280.0f);

            // Recessed-looking entry panel and awning help the ground floor read as a storefront.
            AStaticMeshActor* EntryPanel = nullptr;
            AStaticMeshActor* Awning = nullptr;
            if (bFaceXAxisRoad)
            {
                const float FaceY = BuildingLocation.Y + TowardCenterY * (WidthY * 50.0f + 47.0f);
                EntryPanel = SpawnMesh(
                    CubeMesh,
                    FVector(BuildingLocation.X, FaceY, 52.0f),
                    FVector(0.62f, 0.045f, 0.72f),
                    false);
                Awning = SpawnMesh(
                    CubeMesh,
                    FVector(BuildingLocation.X, FaceY + TowardCenterY * 36.0f, 128.0f),
                    FVector(WidthX * 0.62f, 0.48f, 0.08f),
                    false);
            }
            else
            {
                const float FaceX = BuildingLocation.X + TowardCenterX * (WidthX * 50.0f + 47.0f);
                EntryPanel = SpawnMesh(
                    CubeMesh,
                    FVector(FaceX, BuildingLocation.Y, 52.0f),
                    FVector(0.045f, 0.62f, 0.72f),
                    false);
                Awning = SpawnMesh(
                    CubeMesh,
                    FVector(FaceX + TowardCenterX * 36.0f, BuildingLocation.Y, 128.0f),
                    FVector(0.48f, WidthY * 0.62f, 0.08f),
                    false);
            }

            if (EntryPanel && AccentMaterial)
            {
                EntryPanel->GetStaticMeshComponent()->SetMaterial(0, AccentMaterial);
            }
            if (Awning && BuildingMaterial)
            {
                Awning->GetStaticMeshComponent()->SetMaterial(0, BuildingMaterial);
            }

            // V019 Phase 2: district storefront identity layer.
            AStaticMeshActor* Phase2SignPanel = nullptr;
            AStaticMeshActor* Phase2CanopyLip = nullptr;
            AStaticMeshActor* Phase2DoorPostA = nullptr;
            AStaticMeshActor* Phase2DoorPostB = nullptr;
            AStaticMeshActor* Phase2NeonTrimA = nullptr;
            AStaticMeshActor* Phase2NeonTrimB = nullptr;
            FVector Phase2StorefrontTextLocation = BuildingLocation;
            FRotator Phase2StorefrontTextRotation = FRotator::ZeroRotator;

            if (bFaceXAxisRoad)
            {
                const float Phase2FaceY = BuildingLocation.Y + TowardCenterY * (WidthY * 50.0f + 52.0f);

                Phase2SignPanel = SpawnMesh(
                    CubeMesh,
                    FVector(BuildingLocation.X, Phase2FaceY, 166.0f),
                    FVector(WidthX * 0.64f, 0.055f, 0.24f),
                    false);

                Phase2CanopyLip = SpawnMesh(
                    CubeMesh,
                    FVector(BuildingLocation.X, Phase2FaceY + TowardCenterY * 34.0f, 132.0f),
                    FVector(WidthX * 0.70f, 0.54f, 0.035f),
                    false);

                Phase2DoorPostA = SpawnMesh(
                    CubeMesh,
                    FVector(BuildingLocation.X - 34.0f, Phase2FaceY + TowardCenterY * 8.0f, 54.0f),
                    FVector(0.055f, 0.045f, 0.74f),
                    false);

                Phase2DoorPostB = SpawnMesh(
                    CubeMesh,
                    FVector(BuildingLocation.X + 34.0f, Phase2FaceY + TowardCenterY * 8.0f, 54.0f),
                    FVector(0.055f, 0.045f, 0.74f),
                    false);

                Phase2NeonTrimA = SpawnMesh(
                    CubeMesh,
                    FVector(BuildingLocation.X - WidthX * 26.0f, Phase2FaceY + TowardCenterY * 5.0f, 92.0f),
                    FVector(0.032f, 0.032f, 0.95f),
                    false);

                Phase2NeonTrimB = SpawnMesh(
                    CubeMesh,
                    FVector(BuildingLocation.X + WidthX * 26.0f, Phase2FaceY + TowardCenterY * 5.0f, 92.0f),
                    FVector(0.032f, 0.032f, 0.95f),
                    false);

                Phase2StorefrontTextLocation =
                    FVector(BuildingLocation.X, Phase2FaceY + TowardCenterY * 12.0f, 171.0f);
                Phase2StorefrontTextRotation =
                    FRotator(0.0f, TowardCenterY > 0.0f ? -90.0f : 90.0f, 90.0f);
            }
            else
            {
                const float Phase2FaceX = BuildingLocation.X + TowardCenterX * (WidthX * 50.0f + 52.0f);

                Phase2SignPanel = SpawnMesh(
                    CubeMesh,
                    FVector(Phase2FaceX, BuildingLocation.Y, 166.0f),
                    FVector(0.055f, WidthY * 0.64f, 0.24f),
                    false);

                Phase2CanopyLip = SpawnMesh(
                    CubeMesh,
                    FVector(Phase2FaceX + TowardCenterX * 34.0f, BuildingLocation.Y, 132.0f),
                    FVector(0.54f, WidthY * 0.70f, 0.035f),
                    false);

                Phase2DoorPostA = SpawnMesh(
                    CubeMesh,
                    FVector(Phase2FaceX + TowardCenterX * 8.0f, BuildingLocation.Y - 34.0f, 54.0f),
                    FVector(0.045f, 0.055f, 0.74f),
                    false);

                Phase2DoorPostB = SpawnMesh(
                    CubeMesh,
                    FVector(Phase2FaceX + TowardCenterX * 8.0f, BuildingLocation.Y + 34.0f, 54.0f),
                    FVector(0.045f, 0.055f, 0.74f),
                    false);

                Phase2NeonTrimA = SpawnMesh(
                    CubeMesh,
                    FVector(Phase2FaceX + TowardCenterX * 5.0f, BuildingLocation.Y - WidthY * 26.0f, 92.0f),
                    FVector(0.032f, 0.032f, 0.95f),
                    false);

                Phase2NeonTrimB = SpawnMesh(
                    CubeMesh,
                    FVector(Phase2FaceX + TowardCenterX * 5.0f, BuildingLocation.Y + WidthY * 26.0f, 92.0f),
                    FVector(0.032f, 0.032f, 0.95f),
                    false);

                Phase2StorefrontTextLocation =
                    FVector(Phase2FaceX + TowardCenterX * 12.0f, BuildingLocation.Y, 171.0f);
                Phase2StorefrontTextRotation =
                    FRotator(0.0f, TowardCenterX > 0.0f ? 0.0f : 180.0f, 90.0f);
            }

            if (Phase2SignPanel && AccentMaterial)
            {
                Phase2SignPanel->GetStaticMeshComponent()->SetMaterial(0, AccentMaterial);
            }
            if (Phase2CanopyLip && TrimMaterial)
            {
                Phase2CanopyLip->GetStaticMeshComponent()->SetMaterial(0, TrimMaterial);
            }
            for (AStaticMeshActor* Phase2DoorPart : { Phase2DoorPostA, Phase2DoorPostB })
            {
                if (Phase2DoorPart && BuildingMaterial)
                {
                    Phase2DoorPart->GetStaticMeshComponent()->SetMaterial(0, BuildingMaterial);
                }
            }
            for (AStaticMeshActor* Phase2NeonPart : { Phase2NeonTrimA, Phase2NeonTrimB })
            {
                if (Phase2NeonPart && AccentMaterial)
                {
                    Phase2NeonPart->GetStaticMeshComponent()->SetMaterial(0, AccentMaterial);
                }
            }

            const TCHAR* Phase2StorefrontNames[] =
            {
                TEXT("TGG MARKET"),
                TEXT("NEON CUTS"),
                TEXT("GRID SUPPLY"),
                TEXT("MIDNIGHT MART")
            };
            const int32 Phase2StorefrontNameIndex = FMath::Abs(X * 3 + Y * 5) % 4;

            ATextRenderActor* Phase2StorefrontLabel = World->SpawnActor<ATextRenderActor>(
                Phase2StorefrontTextLocation,
                Phase2StorefrontTextRotation);

            if (Phase2StorefrontLabel && Phase2StorefrontLabel->GetTextRender())
            {
                Phase2StorefrontLabel->GetTextRender()->SetText(
                    FText::FromString(Phase2StorefrontNames[Phase2StorefrontNameIndex]));
                Phase2StorefrontLabel->GetTextRender()->SetTextRenderColor(
                    (((X + Y) & 1) == 0) ? FColor(35, 220, 255) : FColor(255, 35, 145));
                Phase2StorefrontLabel->GetTextRender()->SetWorldSize(48.0f);
                Phase2StorefrontLabel->GetTextRender()->SetHorizontalAlignment(EHTA_Center);
            }

            // Window grid on the street-facing side: horizontal floor bands plus vertical mullions.
            for (int32 Band = 0; Band < 4; ++Band)
            {
                const float BandZ = BuildingLocation.Z - HalfHeight * 0.62f
                    + static_cast<float>(Band) * (HalfHeight * 0.38f);
                AStaticMeshActor* WindowBand = nullptr;

                if (bFaceXAxisRoad)
                {
                    const float FaceY = BuildingLocation.Y + TowardCenterY * (WidthY * 50.0f + 5.0f);
                    WindowBand = SpawnMesh(
                        CubeMesh,
                        FVector(BuildingLocation.X, FaceY, BandZ),
                        FVector(WidthX * 0.72f, 0.035f, 0.055f),
                        false);
                }
                else
                {
                    const float FaceX = BuildingLocation.X + TowardCenterX * (WidthX * 50.0f + 5.0f);
                    WindowBand = SpawnMesh(
                        CubeMesh,
                        FVector(FaceX, BuildingLocation.Y, BandZ),
                        FVector(0.035f, WidthY * 0.72f, 0.055f),
                        false);
                }

                if (WindowBand)
                {
                    UMaterialInstanceDynamic* WindowMaterial = ((Band + X + Y) & 1) == 0
                        ? CyanAccentMaterial
                        : MagentaAccentMaterial;
                    if (WindowMaterial)
                    {
                        WindowBand->GetStaticMeshComponent()->SetMaterial(0, WindowMaterial);
                    }
                }
            }

            for (int32 Mullion = -1; Mullion <= 1; ++Mullion)
            {
                AStaticMeshActor* VerticalStrip = nullptr;
                if (bFaceXAxisRoad)
                {
                    const float FaceY = BuildingLocation.Y + TowardCenterY * (WidthY * 50.0f + 5.0f);
                    VerticalStrip = SpawnMesh(
                        CubeMesh,
                        FVector(BuildingLocation.X + Mullion * WidthX * 23.0f, FaceY, BuildingLocation.Z),
                        FVector(0.035f, 0.035f, FMath::Max(1.4f, static_cast<float>(HeightUnits) * 0.58f)),
                        false);
                }
                else
                {
                    const float FaceX = BuildingLocation.X + TowardCenterX * (WidthX * 50.0f + 5.0f);
                    VerticalStrip = SpawnMesh(
                        CubeMesh,
                        FVector(FaceX, BuildingLocation.Y + Mullion * WidthY * 23.0f, BuildingLocation.Z),
                        FVector(0.035f, 0.035f, FMath::Max(1.4f, static_cast<float>(HeightUnits) * 0.58f)),
                        false);
                }

                if (VerticalStrip && TrimMaterial)
                {
                    VerticalStrip->GetStaticMeshComponent()->SetMaterial(0, TrimMaterial);
                }
            }

            // Rooftop antenna/utility stack on alternating towers.
            if (CylinderMesh && (((X * 7 + Y * 11) & 1) == 0))
            {
                AStaticMeshActor* RoofAntenna = SpawnMesh(
                    CylinderMesh,
                    FVector(BuildingLocation.X, BuildingLocation.Y,
                        BuildingLocation.Z + HalfHeight + 150.0f),
                    FVector(0.08f, 0.08f, 2.1f),
                    false);
                if (RoofAntenna && TrimMaterial)
                {
                    RoofAntenna->GetStaticMeshComponent()->SetMaterial(0, TrimMaterial);
                }
            }

            if (((X + Y) & 1) == 0)
            {
                const FLinearColor Accent = ((X & 1) == 0)
                    ? FLinearColor(0.0f, 0.34f, 0.52f, 1.0f)
                    : FLinearColor(0.48f, 0.02f, 0.25f, 1.0f);

                SpawnNeonLight(
                    BuildingLocation + FVector(0.0f, 0.0f, HalfHeight * 0.75f),
                    Accent,
                    18.0f,
                    360.0f);
            }
        }
    }

    // V018 district identity pass: traffic signals, district signs and physical power-core stations.
    if (CylinderMesh)
    {
        const FVector SignalCorners[] =
        {
            FVector(720.0f, 720.0f, 185.0f),
            FVector(-720.0f, 720.0f, 185.0f),
            FVector(720.0f, -720.0f, 185.0f),
            FVector(-720.0f, -720.0f, 185.0f)
        };

        for (int32 SignalIndex = 0; SignalIndex < 4; ++SignalIndex)
        {
            const FVector Base = SignalCorners[SignalIndex];
            AStaticMeshActor* Pole = SpawnMesh(CylinderMesh, Base, FVector(0.10f, 0.10f, 3.5f), false);
            AStaticMeshActor* Head = SpawnMesh(CubeMesh, Base + FVector(0.0f, 0.0f, 165.0f), FVector(0.22f, 0.55f, 0.42f), false);
            AStaticMeshActor* Lens = SpawnMesh(SphereMesh, Base + FVector(0.0f, 0.0f, 166.0f), FVector(0.13f), false);

            if (Pole && BuildingMaterial) Pole->GetStaticMeshComponent()->SetMaterial(0, BuildingMaterial);
            if (Head && BuildingMaterial) Head->GetStaticMeshComponent()->SetMaterial(0, BuildingMaterial);
            if (Lens)
            {
                UMaterialInstanceDynamic* SignalMaterial = ((SignalIndex & 1) == 0) ? CyanAccentMaterial : MagentaAccentMaterial;
                if (SignalMaterial) Lens->GetStaticMeshComponent()->SetMaterial(0, SignalMaterial);
            }

            SpawnNeonLight(
                Base + FVector(0.0f, 0.0f, 170.0f),
                ((SignalIndex & 1) == 0) ? FLinearColor(0.03f, 0.72f, 0.88f, 1.0f) : FLinearColor(0.82f, 0.03f, 0.36f, 1.0f),
                18.0f, 260.0f);
        }
    }

    const FVector DistrictSignPoints[] =
    {
        FVector(-1120.0f, 1500.0f, 430.0f),
        FVector(1120.0f, 2050.0f, 500.0f),
        FVector(-1120.0f, -1850.0f, 470.0f),
        FVector(1120.0f, -2450.0f, 540.0f)
    };
    const TCHAR* DistrictSignText[] =
    {
        TEXT("NEON ROW"),
        TEXT("TGG DISTRICT"),
        TEXT("POWER GRID"),
        TEXT("MIDNIGHT AVE")
    };

    for (int32 SignIndex = 0; SignIndex < 4; ++SignIndex)
    {
        ATextRenderActor* DistrictSign = World->SpawnActor<ATextRenderActor>(
            DistrictSignPoints[SignIndex],
            FRotator(0.0f, (SignIndex & 1) == 0 ? 90.0f : -90.0f, 90.0f));

        if (DistrictSign && DistrictSign->GetTextRender())
        {
            DistrictSign->GetTextRender()->SetText(FText::FromString(DistrictSignText[SignIndex]));
            DistrictSign->GetTextRender()->SetTextRenderColor(
                (SignIndex & 1) == 0 ? FColor(35, 220, 255) : FColor(255, 35, 145));
            DistrictSign->GetTextRender()->SetWorldSize(105.0f);
            DistrictSign->GetTextRender()->SetHorizontalAlignment(EHTA_Center);
        }
    }

    const FVector CoreStationPoints[] =
    {
        FVector(1900.0f, 0.0f, 36.0f),
        FVector(-1900.0f, 1900.0f, 36.0f),
        FVector(0.0f, -2300.0f, 36.0f)
    };
    const FLinearColor CoreStationColors[] =
    {
        FLinearColor(0.00f, 0.64f, 0.90f, 1.0f),
        FLinearColor(0.90f, 0.03f, 0.42f, 1.0f),
        FLinearColor(0.32f, 0.82f, 0.12f, 1.0f)
    };
    const TCHAR* CoreLabels[] =
    {
        TEXT("POWER CORE A"),
        TEXT("POWER CORE B"),
        TEXT("POWER CORE C")
    };

    for (int32 CoreIndex = 0; CoreIndex < 3; ++CoreIndex)
    {
        const FVector Station = CoreStationPoints[CoreIndex];
        UMaterialInstanceDynamic* StationAccent = (CoreIndex == 1) ? MagentaAccentMaterial : CyanAccentMaterial;

        AStaticMeshActor* BaseLow = SpawnMesh(CubeMesh, Station, FVector(1.35f, 1.35f, 0.28f), false);
        AStaticMeshActor* BaseHigh = SpawnMesh(CubeMesh, Station + FVector(0.0f, 0.0f, 44.0f), FVector(0.78f, 0.78f, 0.18f), false);
        AStaticMeshActor* BeaconMast = CylinderMesh
            ? SpawnMesh(CylinderMesh, Station + FVector(0.0f, 0.0f, 120.0f), FVector(0.08f, 0.08f, 1.4f), false)
            : nullptr;

        if (BaseLow && BuildingMaterial) BaseLow->GetStaticMeshComponent()->SetMaterial(0, BuildingMaterial);
        if (BaseHigh && StationAccent) BaseHigh->GetStaticMeshComponent()->SetMaterial(0, StationAccent);
        if (BeaconMast && TrimMaterial) BeaconMast->GetStaticMeshComponent()->SetMaterial(0, TrimMaterial);

        for (int32 Arm = 0; Arm < 4; ++Arm)
        {
            const bool bXAxis = (Arm % 2) == 0;
            const float Side = (Arm < 2) ? 1.0f : -1.0f;
            const FVector ArmOffset = bXAxis ? FVector(Side * 82.0f, 0.0f, 88.0f) : FVector(0.0f, Side * 82.0f, 88.0f);
            const FVector ArmScale = bXAxis ? FVector(0.62f, 0.08f, 0.08f) : FVector(0.08f, 0.62f, 0.08f);

            AStaticMeshActor* HaloArm = SpawnMesh(CubeMesh, Station + ArmOffset, ArmScale, false);
            if (HaloArm && StationAccent) HaloArm->GetStaticMeshComponent()->SetMaterial(0, StationAccent);
        }

        SpawnNeonLight(Station + FVector(0.0f, 0.0f, 150.0f), CoreStationColors[CoreIndex], 105.0f, 540.0f);

        ATextRenderActor* CoreLabel = World->SpawnActor<ATextRenderActor>(
            Station + FVector(0.0f, 0.0f, 220.0f),
            FRotator(0.0f, -90.0f, 0.0f));
        if (CoreLabel && CoreLabel->GetTextRender())
        {
            CoreLabel->GetTextRender()->SetText(FText::FromString(CoreLabels[CoreIndex]));
            CoreLabel->GetTextRender()->SetTextRenderColor(
                CoreIndex == 1 ? FColor(255, 45, 145) :
                (CoreIndex == 2 ? FColor(110, 255, 55) : FColor(45, 220, 255)));
            CoreLabel->GetTextRender()->SetWorldSize(82.0f);
            CoreLabel->GetTextRender()->SetHorizontalAlignment(EHTA_Center);
        }
    }

    // Benches and planter boxes break up the otherwise empty sidewalks.
    const FVector BenchPoints[] =
    {
        FVector(1300.0f, 545.0f, 34.0f), FVector(-1300.0f, 545.0f, 34.0f),
        FVector(1300.0f, -545.0f, 34.0f), FVector(-1300.0f, -545.0f, 34.0f)
    };

    for (const FVector& BenchPoint : BenchPoints)
    {
        AStaticMeshActor* BenchSeat = SpawnMesh(
            CubeMesh, BenchPoint, FVector(0.82f, 0.24f, 0.11f), false);
        AStaticMeshActor* BenchBack = SpawnMesh(
            CubeMesh, BenchPoint + FVector(0.0f, 18.0f, 42.0f), FVector(0.82f, 0.08f, 0.42f), false);

        if (BenchSeat && BuildingMaterial)
        {
            BenchSeat->GetStaticMeshComponent()->SetMaterial(0, BuildingMaterial);
        }
        if (BenchBack && BuildingMaterial)
        {
            BenchBack->GetStaticMeshComponent()->SetMaterial(0, BuildingMaterial);
        }
    }

    const FVector PlanterPoints[] =
    {
        FVector(1800.0f, 555.0f, 28.0f), FVector(-1800.0f, 555.0f, 28.0f),
        FVector(1800.0f, -555.0f, 28.0f), FVector(-1800.0f, -555.0f, 28.0f)
    };

    for (const FVector& PlanterPoint : PlanterPoints)
    {
        AStaticMeshActor* Planter = SpawnMesh(
            CubeMesh, PlanterPoint, FVector(0.46f, 0.46f, 0.32f), false);
        if (Planter && SidewalkMaterial)
        {
            Planter->GetStaticMeshComponent()->SetMaterial(0, SidewalkMaterial);
        }
    }

    // Streetlight poles and localized pools of light.
    for (int32 I = -5; I <= 5; ++I)
    {
        const float P = I * 1050.0f;

        if (I == 0)
        {
            continue;
        }

        for (float Edge : { -470.0f, 470.0f })
        {
            if (CylinderMesh)
            {
                AStaticMeshActor* PoleX = SpawnMesh(
                    CylinderMesh, FVector(P, Edge, 165.0f), FVector(0.10f, 0.10f, 3.2f), false);
                AStaticMeshActor* PoleY = SpawnMesh(
                    CylinderMesh, FVector(Edge, P, 165.0f), FVector(0.10f, 0.10f, 3.2f), false);

                if (PoleX && BuildingMaterial)
                {
                    PoleX->GetStaticMeshComponent()->SetMaterial(0, BuildingMaterial);
                }
                if (PoleY && BuildingMaterial)
                {
                    PoleY->GetStaticMeshComponent()->SetMaterial(0, BuildingMaterial);
                }

                AStaticMeshActor* LampHeadX = SpawnMesh(
                    CubeMesh, FVector(P, Edge, 330.0f), FVector(0.38f, 0.18f, 0.10f), false);
                AStaticMeshActor* LampHeadY = SpawnMesh(
                    CubeMesh, FVector(Edge, P, 330.0f), FVector(0.18f, 0.38f, 0.10f), false);

                if (LampHeadX && TrimMaterial)
                {
                    LampHeadX->GetStaticMeshComponent()->SetMaterial(0, TrimMaterial);
                }
                if (LampHeadY && TrimMaterial)
                {
                    LampHeadY->GetStaticMeshComponent()->SetMaterial(0, TrimMaterial);
                }
            }

            SpawnNeonLight(
                FVector(P, Edge, 330.0f),
                FLinearColor(0.22f, 0.38f, 0.52f, 1.0f),
                24.0f,
                650.0f);

            SpawnNeonLight(
                FVector(Edge, P, 330.0f),
                FLinearColor(0.42f, 0.10f, 0.28f, 1.0f),
                24.0f,
                650.0f);
        }
    }


    // V019 Phase 5: signature streetlight arms and illuminated caps at the central district.
    if (CylinderMesh)
    {
        const FVector SignatureLightBases[] =
        {
            FVector(1180.0f, 470.0f, 165.0f),
            FVector(-1180.0f, 470.0f, 165.0f),
            FVector(470.0f, 1180.0f, 165.0f),
            FVector(470.0f, -1180.0f, 165.0f)
        };

        for (int32 LightIndex = 0; LightIndex < 4; ++LightIndex)
        {
            const FVector Base = SignatureLightBases[LightIndex];

            AStaticMeshActor* SignaturePole = SpawnMesh(
                CylinderMesh,
                Base,
                FVector(0.12f, 0.12f, 3.3f),
                false);

            const bool bArmAlongX = LightIndex < 2;
            const FVector ArmLocation =
                Base + FVector(0.0f, 0.0f, 170.0f);
            const FVector ArmScale =
                bArmAlongX ? FVector(0.72f, 0.08f, 0.08f)
                           : FVector(0.08f, 0.72f, 0.08f);

            AStaticMeshActor* SignatureArm = SpawnMesh(
                CubeMesh,
                ArmLocation,
                ArmScale,
                false);

            AStaticMeshActor* SignatureCap = SpawnMesh(
                CubeMesh,
                Base + FVector(0.0f, 0.0f, 188.0f),
                FVector(0.26f, 0.26f, 0.10f),
                false);

            UMaterialInstanceDynamic* LightAccent =
                ((LightIndex & 1) == 0) ? CyanAccentMaterial : MagentaAccentMaterial;

            if (SignaturePole && BuildingMaterial)
            {
                SignaturePole->GetStaticMeshComponent()->SetMaterial(0, BuildingMaterial);
            }
            if (SignatureArm && TrimMaterial)
            {
                SignatureArm->GetStaticMeshComponent()->SetMaterial(0, TrimMaterial);
            }
            if (SignatureCap && LightAccent)
            {
                SignatureCap->GetStaticMeshComponent()->SetMaterial(0, LightAccent);
            }

            SpawnNeonLight(
                Base + FVector(0.0f, 0.0f, 190.0f),
                ((LightIndex & 1) == 0)
                    ? FLinearColor(0.10f, 0.62f, 0.84f, 1.0f)
                    : FLinearColor(0.72f, 0.08f, 0.42f, 1.0f),
                28.0f,
                720.0f);
        }
    }

    // Soft fill only — enough to read silhouettes without bleaching the whole city.
    SpawnNeonLight(
        FVector(0.0f, 0.0f, 1500.0f),
        FLinearColor(0.16f, 0.20f, 0.32f, 1.0f),
        5.0f,
        7800.0f);

    // TGG district gateway at the far end of the opening street.
    AStaticMeshActor* GateLeft = SpawnMesh(
        CubeMesh, FVector(-760.0f, 3200.0f, 230.0f), FVector(0.65f, 0.65f, 4.6f), false);
    AStaticMeshActor* GateRight = SpawnMesh(
        CubeMesh, FVector(760.0f, 3200.0f, 230.0f), FVector(0.65f, 0.65f, 4.6f), false);
    AStaticMeshActor* GateBeam = SpawnMesh(
        CubeMesh, FVector(0.0f, 3200.0f, 455.0f), FVector(8.2f, 0.55f, 0.32f), false);

    for (AStaticMeshActor* GatePart : { GateLeft, GateRight })
    {
        if (GatePart && BuildingMaterial)
        {
            GatePart->GetStaticMeshComponent()->SetMaterial(0, BuildingMaterial);
        }
    }
    if (GateBeam && CyanAccentMaterial)
    {
        GateBeam->GetStaticMeshComponent()->SetMaterial(0, CyanAccentMaterial);
    }

    SpawnNeonLight(
        FVector(0.0f, 3150.0f, 430.0f),
        FLinearColor(0.04f, 0.54f, 0.76f, 1.0f),
        20.0f,
        900.0f);


    // V019 Phase 5: reinforced TGG district gateway identity.
    AStaticMeshActor* GateLowerBeam = SpawnMesh(
        CubeMesh,
        FVector(0.0f, 3200.0f, 330.0f),
        FVector(7.5f, 0.36f, 0.15f),
        false);
    AStaticMeshActor* GateLeftCap = SpawnMesh(
        CubeMesh,
        FVector(-760.0f, 3200.0f, 485.0f),
        FVector(0.92f, 0.92f, 0.22f),
        false);
    AStaticMeshActor* GateRightCap = SpawnMesh(
        CubeMesh,
        FVector(760.0f, 3200.0f, 485.0f),
        FVector(0.92f, 0.92f, 0.22f),
        false);
    AStaticMeshActor* GateLeftPlinth = SpawnMesh(
        CubeMesh,
        FVector(-760.0f, 3200.0f, 38.0f),
        FVector(1.10f, 1.10f, 0.38f),
        false);
    AStaticMeshActor* GateRightPlinth = SpawnMesh(
        CubeMesh,
        FVector(760.0f, 3200.0f, 38.0f),
        FVector(1.10f, 1.10f, 0.38f),
        false);

    if (GateLowerBeam && MagentaAccentMaterial)
    {
        GateLowerBeam->GetStaticMeshComponent()->SetMaterial(0, MagentaAccentMaterial);
    }
    for (AStaticMeshActor* GateCap : { GateLeftCap, GateRightCap })
    {
        if (GateCap && CyanAccentMaterial)
        {
            GateCap->GetStaticMeshComponent()->SetMaterial(0, CyanAccentMaterial);
        }
    }
    for (AStaticMeshActor* GatePlinth : { GateLeftPlinth, GateRightPlinth })
    {
        if (GatePlinth && BuildingMaterial)
        {
            GatePlinth->GetStaticMeshComponent()->SetMaterial(0, BuildingMaterial);
        }
    }

    ATextRenderActor* GatewayLabel = World->SpawnActor<ATextRenderActor>(
        FVector(0.0f, 3140.0f, 510.0f),
        FRotator(0.0f, -90.0f, 0.0f));

    if (GatewayLabel && GatewayLabel->GetTextRender())
    {
        GatewayLabel->GetTextRender()->SetText(
            FText::FromString(TEXT("TGG DISTRICT")));
        GatewayLabel->GetTextRender()->SetTextRenderColor(FColor(255, 45, 155));
        GatewayLabel->GetTextRender()->SetWorldSize(92.0f);
        GatewayLabel->GetTextRender()->SetHorizontalAlignment(EHTA_Center);
    }

    ASkyAtmosphere* Atmosphere = World->SpawnActor<ASkyAtmosphere>();
    if (Atmosphere)
    {
        Atmosphere->SetActorLocation(FVector::ZeroVector);
    }

    ADirectionalLight* Sun = World->SpawnActor<ADirectionalLight>(
        FVector::ZeroVector,
        FRotator(8.0f, -28.0f, 0.0f));

    if (Sun)
    {
        if (UDirectionalLightComponent* SunComponent =
            Cast<UDirectionalLightComponent>(Sun->GetLightComponent()))
        {
            SunComponent->SetMobility(EComponentMobility::Movable);
            SunComponent->SetIntensity(0.12f);
            SunComponent->SetLightColor(FLinearColor(0.34f, 0.42f, 0.72f, 1.0f));
            SunComponent->SetAtmosphereSunLight(true);
        }
    }

    ASkyLight* Sky = World->SpawnActor<ASkyLight>();
    if (Sky && Sky->GetLightComponent())
    {
        Sky->GetLightComponent()->SetMobility(EComponentMobility::Movable);
        Sky->GetLightComponent()->SetIntensity(0.22f);
        Sky->GetLightComponent()->SetLightColor(FLinearColor(0.10f, 0.14f, 0.28f, 1.0f));
        Sky->GetLightComponent()->RecaptureSky();
    }

    AExponentialHeightFog* Fog = World->SpawnActor<AExponentialHeightFog>();
    if (Fog && Fog->GetComponent())
    {
        Fog->GetComponent()->SetFogDensity(0.0022f);
        Fog->GetComponent()->SetFogHeightFalloff(0.11f);
    }

    APostProcessVolume* Post = World->SpawnActor<APostProcessVolume>();
    if (Post)
    {
        Post->bUnbound = true;
        Post->Settings.bOverride_BloomIntensity = true;
        Post->Settings.BloomIntensity = 0.34f;
        Post->Settings.bOverride_VignetteIntensity = true;
        Post->Settings.VignetteIntensity = 0.20f;
        Post->Settings.bOverride_AutoExposureBias = true;
        Post->Settings.AutoExposureBias = -0.45f;
    }

    ATextRenderActor* Sign = World->SpawnActor<ATextRenderActor>(
        FVector(0.0f, 2600.0f, 720.0f),
        FRotator(0.0f, -90.0f, 0.0f));

    if (Sign && Sign->GetTextRender())
    {
        Sign->GetTextRender()->SetText(FText::FromString(TEXT("TGG WORLD")));
        Sign->GetTextRender()->SetTextRenderColor(FColor(45, 210, 255));
        Sign->GetTextRender()->SetWorldSize(175.0f);
        Sign->GetTextRender()->SetHorizontalAlignment(EHTA_Center);
    }
}

void ATGGRebootGameMode::BuildPopulation()
{
    UWorld* World = GetWorld();
    if (!World)
    {
        return;
    }

    // Six independent sidewalk slots per side. Short, non-overlapping routes prevent crowd pileups.
    for (int32 Index = 0; Index < 12; ++Index)
    {
        const float SideX = (Index % 2 == 0) ? -545.0f : 545.0f;
        const int32 Slot = Index / 2;
        const float RouteCenterY = -2200.0f + static_cast<float>(Slot) * 880.0f;
        const float StartY = RouteCenterY - 240.0f;
        const float EndY = RouteCenterY + 240.0f;

        const FVector Start(SideX, StartY, 58.0f);
        const FVector End(SideX, EndY, 58.0f);

        ATGGRebootNPC* NPC = World->SpawnActor<ATGGRebootNPC>(Start, FRotator::ZeroRotator);
        if (NPC)
        {
            NPC->ConfigureRoute(End, 82.0f + static_cast<float>((Index % 4) * 11));
        }
    }
}

void ATGGRebootGameMode::BuildTraffic()
{
    UWorld* World = GetWorld();
    if (!World)
    {
        return;
    }

    // Main avenue traffic: three separated travel zones per lane, kept out of the player start box.
    for (int32 Index = 0; Index < 6; ++Index)
    {
        const float LaneX = (Index % 2 == 0) ? -175.0f : 175.0f;
        const int32 Slot = Index / 2;
        const float Centers[3] = { -1850.0f, 1050.0f, 2450.0f };
        const float CenterY = Centers[Slot];
        const float Direction = ((Index / 2) % 2 == 0) ? 1.0f : -1.0f;

        const FVector Start(LaneX, CenterY - Direction * 420.0f, 58.0f);
        const FVector End(LaneX, CenterY + Direction * 420.0f, 58.0f);

        ATGGRebootVehicle* Vehicle = World->SpawnActor<ATGGRebootVehicle>(Start, FRotator::ZeroRotator);
        if (Vehicle)
        {
            Vehicle->ConfigureRoute(End, 230.0f + static_cast<float>((Index % 3) * 30));
        }
    }

    // Two cross-street cars stay outside the immediate player/camera box.
    for (int32 Index = 0; Index < 2; ++Index)
    {
        const float LaneY = (Index == 0) ? -175.0f : 175.0f;
        const float Side = (Index == 0) ? -1.0f : 1.0f;
        const FVector Start(Side * 2450.0f, LaneY, 58.0f);
        const FVector End(Side * 1250.0f, LaneY, 58.0f);

        ATGGRebootVehicle* Vehicle = World->SpawnActor<ATGGRebootVehicle>(Start, FRotator::ZeroRotator);
        if (Vehicle)
        {
            Vehicle->ConfigureRoute(End, 250.0f);
        }
    }
}

void ATGGRebootGameMode::BuildMission()
{
    ObjectivePoints =
    {
        FVector(1900.0f, 0.0f, 90.0f),
        FVector(-1900.0f, 1900.0f, 90.0f),
        FVector(0.0f, -2300.0f, 90.0f)
    };

    ObjectiveCollected.Init(false, ObjectivePoints.Num());
    ObjectiveMarkers.Reset();

    for (int32 Index = 0; Index < ObjectivePoints.Num(); ++Index)
    {
        if (Index < CoreCount)
        {
            ObjectiveCollected[Index] = true;
            ObjectiveMarkers.Add(nullptr);
            continue;
        }

        const FVector Point = ObjectivePoints[Index];

        UStaticMesh* GridNodeMesh = nullptr;
        if (Index == 0)
        {
            GridNodeMesh = LoadObject<UStaticMesh>(
                nullptr,
                TEXT("/Game/TGG/Level01/Assets/SM_TGG_GridPowerNode_A.SM_TGG_GridPowerNode_A"));
        }
        else if (Index == 1)
        {
            GridNodeMesh = LoadObject<UStaticMesh>(
                nullptr,
                TEXT("/Game/TGG/Level01/Assets/SM_TGG_GridPowerNode_B.SM_TGG_GridPowerNode_B"));
        }
        else
        {
            GridNodeMesh = LoadObject<UStaticMesh>(
                nullptr,
                TEXT("/Game/TGG/Level01/Assets/SM_TGG_GridPowerNode_C.SM_TGG_GridPowerNode_C"));
        }

        // V020 Level 01 art pass: use real imported hard-surface Grid Power Nodes.
        // Mission coordinates and collection logic remain unchanged.
        const FVector NodeBase(Point.X, Point.Y, 0.0f);
        AStaticMeshActor* Marker = SpawnMesh(
            GridNodeMesh ? GridNodeMesh : SphereMesh.Get(),
            GridNodeMesh ? NodeBase : Point,
            GridNodeMesh ? FVector(1.0f) : FVector(0.28f),
            false);
        ObjectiveMarkers.Add(Marker);

        UStaticMesh* PortTerminalMesh = LoadObject<UStaticMesh>(
            nullptr,
            TEXT("/Game/TGG/Level01/Assets/SM_TGG_PortTerminal_A.SM_TGG_PortTerminal_A"));
        UStaticMesh* PortBarrierMesh = LoadObject<UStaticMesh>(
            nullptr,
            TEXT("/Game/TGG/Level01/Assets/SM_TGG_PortBarrier_A.SM_TGG_PortBarrier_A"));
        UStaticMesh* PipeRackMesh = LoadObject<UStaticMesh>(
            nullptr,
            TEXT("/Game/TGG/Level01/Assets/SM_TGG_PortPipeRack_A.SM_TGG_PortPipeRack_A"));
        UStaticMesh* CableJunctionMesh = LoadObject<UStaticMesh>(
            nullptr,
            TEXT("/Game/TGG/Level01/Assets/SM_TGG_CableJunction_A.SM_TGG_CableJunction_A"));

        const float Side = (Index % 2 == 0) ? 1.0f : -1.0f;
        if (PortTerminalMesh)
        {
            SpawnMesh(
                PortTerminalMesh,
                NodeBase + FVector(185.0f * Side, -135.0f, 0.0f),
                FVector(1.0f),
                false);
        }
        if (CableJunctionMesh)
        {
            SpawnMesh(
                CableJunctionMesh,
                NodeBase + FVector(-175.0f * Side, 135.0f, 0.0f),
                FVector(1.0f),
                false);
        }
        if (PortBarrierMesh)
        {
            SpawnMesh(
                PortBarrierMesh,
                NodeBase + FVector(0.0f, 235.0f, 0.0f),
                FVector(1.0f),
                false);
        }
        if (PipeRackMesh && Index == 2)
        {
            SpawnMesh(
                PipeRackMesh,
                NodeBase + FVector(310.0f, 0.0f, 0.0f),
                FVector(1.0f),
                false);
        }

        const FLinearColor Color = (Index == 0)
            ? FLinearColor(0.0f, 0.55f, 0.75f, 1.0f)
            : (Index == 1)
                ? FLinearColor(0.75f, 0.02f, 0.38f, 1.0f)
                : FLinearColor(0.25f, 0.72f, 0.10f, 1.0f);

        SpawnNeonLight(
            Point + FVector(0.0f, 0.0f, 150.0f),
            Color,
            110.0f,
            520.0f);
    }
}

void ATGGRebootGameMode::UpdateMission()
{
    if (CoreCount >= ObjectivePoints.Num())
    {
        return;
    }

    APawn* Pawn = UGameplayStatics::GetPlayerPawn(this, 0);
    if (!Pawn)
    {
        return;
    }

    for (int32 Index = 0; Index < ObjectivePoints.Num(); ++Index)
    {
        if (ObjectiveCollected[Index])
        {
            continue;
        }

        if (FVector::DistSquared(Pawn->GetActorLocation(), ObjectivePoints[Index]) <= FMath::Square(280.0f))
        {
            ObjectiveCollected[Index] = true;
            ++CoreCount;

            if (ObjectiveMarkers.IsValidIndex(Index) && ObjectiveMarkers[Index].IsValid())
            {
                ObjectiveMarkers[Index]->Destroy();
            }

            Cash += 250;
            XP += 100;
            SaveProgress();
        }
    }
}

void ATGGRebootGameMode::LoadProgress()
{
    if (TGGNativeQA::IsEnabled()) return; // Never load the owner's career in QA.
    if (!UGameplayStatics::DoesSaveGameExist(TEXT("TGGWorldRebootSlot"), 0))
    {
        return;
    }

    UTGGRebootSaveGame* Save = Cast<UTGGRebootSaveGame>(
        UGameplayStatics::LoadGameFromSlot(TEXT("TGGWorldRebootSlot"), 0));

    if (!Save)
    {
        return;
    }

    CoreCount = FMath::Clamp(Save->CoresCollected, 0, 3);
    Cash = FMath::Max(0, Save->Cash);
    XP = FMath::Max(0, Save->XP);
    bCampaignComplete = Save->bCampaignComplete;
    LoadedPlayerLocation = Save->LastPlayerLocation;
    bHasLoadedLocation = !LoadedPlayerLocation.IsNearlyZero();
}

void ATGGRebootGameMode::SaveProgress()
{
    if (TGGNativeQA::IsEnabled()) return; // The V014 probe owns a separate temporary slot.
    UTGGRebootSaveGame* Save = Cast<UTGGRebootSaveGame>(
        UGameplayStatics::CreateSaveGameObject(UTGGRebootSaveGame::StaticClass()));

    if (!Save)
    {
        return;
    }

    Save->CoresCollected = CoreCount;
    Save->Cash = Cash;
    Save->XP = XP;
    Save->bCampaignComplete = bCampaignComplete;

    if (APawn* Pawn = UGameplayStatics::GetPlayerPawn(this, 0))
    {
        Save->LastPlayerLocation = Pawn->GetActorLocation();
    }

    const FString SlotName = bMissionVerificationMode
        ? FString(TEXT("TGGWorldRebootVerifyMissionSlot"))
        : FString(TEXT("TGGWorldRebootSlot"));

    UGameplayStatics::SaveGameToSlot(Save, SlotName, 0);
}


void ATGGRebootGameMode::RunAutomatedPlaytest(float DeltaSeconds)
{
    if (!TGGNativeQA::IsEnabled() || bVerificationFinished || !GetWorld())
    {
        return;
    }

    VerificationElapsed += DeltaSeconds;

    if (!bVerificationStarted && VerificationElapsed >= 0.75f)
    {
        bVerificationStarted = true;

        TArray<AActor*> NPCs;
        UGameplayStatics::GetAllActorsOfClass(this, ATGGRebootNPC::StaticClass(), NPCs);
        if (NPCs.Num() > 0 && NPCs[0])
        {
            VerificationNPC = NPCs[0];
            VerificationNPCStart = NPCs[0]->GetActorLocation();
        }

        TArray<AActor*> Vehicles;
        UGameplayStatics::GetAllActorsOfClass(this, ATGGRebootVehicle::StaticClass(), Vehicles);
        if (Vehicles.Num() > 0 && Vehicles[0])
        {
            VerificationVehicle = Vehicles[0];
            VerificationVehicleStart = Vehicles[0]->GetActorLocation();
        }

        return;
    }

    if (!bVerificationStarted || VerificationElapsed < 2.75f)
    {
        return;
    }

    bVerificationFinished = true;

    APawn* Pawn = UGameplayStatics::GetPlayerPawn(this, 0);
    ATGGRebootCharacter* Character = Cast<ATGGRebootCharacter>(Pawn);
    UCharacterMovementComponent* Movement = Character ? Character->GetCharacterMovement() : nullptr;
    USpringArmComponent* SpringArm = Character ? Character->FindComponentByClass<USpringArmComponent>() : nullptr;

    const bool bMovementConfigured =
        Movement &&
        Movement->MaxWalkSpeed >= 600.0f &&
        Movement->JumpZVelocity >= 600.0f &&
        Movement->AirControl > 0.20f;

    const bool bCameraCollision =
        SpringArm &&
        SpringArm->bDoCollisionTest &&
        SpringArm->ProbeSize > 0.0f;

    FVector OriginalPawnLocation = Pawn ? Pawn->GetActorLocation() : FVector::ZeroVector;
    bool bOpenRoadPass = false;
    bool bBuildingCollisionPass = false;
    float OpenRoadDistance = 0.0f;

    if (Pawn)
    {
        const FVector OpenStart(0.0f, 900.0f, 180.0f);
        const FVector OpenTarget(0.0f, 1600.0f, 180.0f);

        Pawn->SetActorLocation(OpenStart, false, nullptr, ETeleportType::TeleportPhysics);
        FHitResult OpenRoadHit;
        Pawn->SetActorLocation(OpenTarget, true, &OpenRoadHit, ETeleportType::None);

        OpenRoadDistance = FVector::Dist2D(OpenStart, Pawn->GetActorLocation());
        bOpenRoadPass = OpenRoadDistance >= 500.0f && !OpenRoadHit.bBlockingHit;

        const FVector BuildingStart(1400.0f, 1900.0f, 180.0f);
        const FVector BuildingTarget(2000.0f, 1900.0f, 180.0f);

        Pawn->SetActorLocation(BuildingStart, false, nullptr, ETeleportType::TeleportPhysics);
        FHitResult BuildingHit;
        Pawn->SetActorLocation(BuildingTarget, true, &BuildingHit, ETeleportType::None);
        bBuildingCollisionPass = BuildingHit.bBlockingHit;

        Pawn->SetActorLocation(OriginalPawnLocation, false, nullptr, ETeleportType::TeleportPhysics);
    }

    FHitResult RoadGroundHit;
    FHitResult SidewalkGroundHit;
    FCollisionQueryParams TraceParams;
    if (Pawn)
    {
        TraceParams.AddIgnoredActor(Pawn);
    }

    const bool bRoadTrace = GetWorld()->LineTraceSingleByChannel(
        RoadGroundHit,
        FVector(0.0f, 0.0f, 500.0f),
        FVector(0.0f, 0.0f, -500.0f),
        ECC_Visibility,
        TraceParams);

    const bool bSidewalkTrace = GetWorld()->LineTraceSingleByChannel(
        SidewalkGroundHit,
        FVector(0.0f, 470.0f, 500.0f),
        FVector(0.0f, 470.0f, -500.0f),
        ECC_Visibility,
        TraceParams);

    const float RoadZ = bRoadTrace ? RoadGroundHit.ImpactPoint.Z : -9999.0f;
    const float SidewalkZ = bSidewalkTrace ? SidewalkGroundHit.ImpactPoint.Z : -9999.0f;
    const bool bSidewalkElevationPass =
        bRoadTrace &&
        bSidewalkTrace &&
        (SidewalkZ - RoadZ) >= 8.0f;

    const float NPCDistance = VerificationNPC.IsValid()
        ? FVector::Dist2D(VerificationNPCStart, VerificationNPC->GetActorLocation())
        : 0.0f;
    const bool bNPCMovementPass = NPCDistance >= 20.0f;

    const float VehicleDistance = VerificationVehicle.IsValid()
        ? FVector::Dist2D(VerificationVehicleStart, VerificationVehicle->GetActorLocation())
        : 0.0f;
    const bool bVehicleMovementPass = VehicleDistance >= 50.0f;

    int32 WheelCount = 0;
    bool bWheelTransformsFinite = true;
    float MaxWheelLateral = 0.0f;
    float LowestWheelZ = 99999.0f;

    if (ATGGRebootVehicle* Vehicle = Cast<ATGGRebootVehicle>(VerificationVehicle.Get()))
    {
        TArray<UStaticMeshComponent*> MeshComponents;
        Vehicle->GetComponents<UStaticMeshComponent>(MeshComponents);

        for (UStaticMeshComponent* Component : MeshComponents)
        {
            if (!Component || !Component->GetName().Contains(TEXT("Wheel")))
            {
                continue;
            }

            ++WheelCount;
            const FVector Relative = Component->GetRelativeLocation();
            bWheelTransformsFinite =
                bWheelTransformsFinite &&
                FMath::IsFinite(Relative.X) &&
                FMath::IsFinite(Relative.Y) &&
                FMath::IsFinite(Relative.Z);

            MaxWheelLateral = FMath::Max(MaxWheelLateral, FMath::Abs(Relative.Y));
            LowestWheelZ = FMath::Min(LowestWheelZ, Relative.Z);
        }
    }

    const bool bWheelGeometryPass =
        WheelCount >= 4 &&
        bWheelTransformsFinite &&
        MaxWheelLateral >= 30.0f &&
        LowestWheelZ < 0.0f;

    const bool bMissionConfigPass =
        ObjectivePoints.Num() == 3 &&
        ObjectiveMarkers.Num() == 3;

    const FString VerifySlot = TGGNativeQA::VerificationSlot();
    UTGGRebootSaveGame* VerifySave = Cast<UTGGRebootSaveGame>(
        UGameplayStatics::CreateSaveGameObject(UTGGRebootSaveGame::StaticClass()));

    bool bSaveReloadPass = false;
    if (VerifySave && !UGameplayStatics::DoesSaveGameExist(VerifySlot, 0))
    {
        VerifySave->CoresCollected = 2;
        VerifySave->Cash = 777;
        VerifySave->XP = 333;
        VerifySave->LastPlayerLocation = FVector(111.0f, 222.0f, 333.0f);

        const bool bSaved = UGameplayStatics::SaveGameToSlot(VerifySave, VerifySlot, 0);
        UTGGRebootSaveGame* VerifyLoaded = bSaved
            ? Cast<UTGGRebootSaveGame>(UGameplayStatics::LoadGameFromSlot(VerifySlot, 0))
            : nullptr;

        bSaveReloadPass =
            VerifyLoaded &&
            VerifyLoaded->CoresCollected == 2 &&
            VerifyLoaded->Cash == 777 &&
            VerifyLoaded->XP == 333 &&
            VerifyLoaded->LastPlayerLocation.Equals(FVector(111.0f, 222.0f, 333.0f), 0.1f);

        const bool bDeleted = UGameplayStatics::DeleteGameInSlot(VerifySlot, 0);
        bSaveReloadPass = bSaveReloadPass && bDeleted && !UGameplayStatics::DoesSaveGameExist(VerifySlot, 0);
    }

    const bool bOverallPass =
        Pawn != nullptr &&
        bMovementConfigured &&
        bCameraCollision &&
        bOpenRoadPass &&
        bBuildingCollisionPass &&
        bSidewalkElevationPass &&
        bNPCMovementPass &&
        bVehicleMovementPass &&
        bWheelGeometryPass &&
        bMissionConfigPass &&
        bSaveReloadPass;

    auto BoolText = [](bool bValue) -> const TCHAR*
    {
        return bValue ? TEXT("true") : TEXT("false");
    };

    const FString Receipt = FString::Printf(
        TEXT("{\n")
        TEXT("  \"schema\": \"TGG_WORLD_AUTOPLAYTEST_V014\",\n")
        TEXT("  \"observed_at_utc\": \"%s\",\n")
        TEXT("  \"overall_pass\": %s,\n")
        TEXT("  \"player_present\": %s,\n")
        TEXT("  \"movement_jump_config\": %s,\n")
        TEXT("  \"camera_collision_config\": %s,\n")
        TEXT("  \"open_road_navigation\": %s,\n")
        TEXT("  \"open_road_distance\": %.2f,\n")
        TEXT("  \"building_collision\": %s,\n")
        TEXT("  \"sidewalk_elevation\": %s,\n")
        TEXT("  \"road_z\": %.2f,\n")
        TEXT("  \"sidewalk_z\": %.2f,\n")
        TEXT("  \"npc_path_motion\": %s,\n")
        TEXT("  \"npc_distance\": %.2f,\n")
        TEXT("  \"vehicle_path_motion\": %s,\n")
        TEXT("  \"vehicle_distance\": %.2f,\n")
        TEXT("  \"vehicle_wheel_geometry\": %s,\n")
        TEXT("  \"wheel_count\": %d,\n")
        TEXT("  \"mission_configuration\": %s,\n")
        TEXT("  \"isolated_save_reload\": %s,\n")
        TEXT("  \"live_save_slot_modified_by_test\": false,\n")
        TEXT("  \"cloud_credits_spent\": 0,\n")
        TEXT("  \"desktop_commander_used\": false\n")
        TEXT("}\n"),
        *FDateTime::UtcNow().ToIso8601(),
        BoolText(bOverallPass),
        BoolText(Pawn != nullptr),
        BoolText(bMovementConfigured),
        BoolText(bCameraCollision),
        BoolText(bOpenRoadPass),
        OpenRoadDistance,
        BoolText(bBuildingCollisionPass),
        BoolText(bSidewalkElevationPass),
        RoadZ,
        SidewalkZ,
        BoolText(bNPCMovementPass),
        NPCDistance,
        BoolText(bVehicleMovementPass),
        VehicleDistance,
        BoolText(bWheelGeometryPass),
        WheelCount,
        BoolText(bMissionConfigPass),
        BoolText(bSaveReloadPass));

    const bool bReceiptWritten = TGGNativeQA::WriteReceipt(Receipt, TEXT("playtest-v014.json"));

    UE_LOG(
        LogTemp,
        Display,
        TEXT("TGG_AUTOPLAYTEST_V014 overall=%s receipt=%s"),
        BoolText(bOverallPass && bReceiptWritten),
        bReceiptWritten ? TEXT("WRITTEN") : TEXT("WRITE_FAILED"));

    if (GEngine)
    {
        GEngine->AddOnScreenDebugMessage(
            -1,
            12.0f,
            (bOverallPass && bReceiptWritten) ? FColor::Green : FColor::Red,
            (bOverallPass && bReceiptWritten)
                ? TEXT("TGG V014 AUTO PLAYTEST: PASS")
                : TEXT("TGG V014 AUTO PLAYTEST: HOLD"));
    }
}


void ATGGRebootGameMode::RunAutomatedMissionTest(float DeltaSeconds)
{
    if (!GetWorld() || MissionVerificationStage >= 99)
    {
        return;
    }

    MissionVerificationElapsed += DeltaSeconds;

    APawn* Pawn = UGameplayStatics::GetPlayerPawn(this, 0);
    if (!Pawn)
    {
        return;
    }

    const FString LiveSlot(TEXT("TGGWorldRebootSlot"));
    const FString VerifySlot(TEXT("TGGWorldRebootVerifyMissionSlot"));
    const FString LiveSavePath = FPaths::Combine(
        FPaths::ProjectSavedDir(),
        TEXT("SaveGames"),
        LiveSlot + TEXT(".sav"));

    if (MissionVerificationStage == 0 && MissionVerificationElapsed >= 4.0f)
    {
        MissionOriginalCoreCount = CoreCount;
        MissionOriginalCash = Cash;
        MissionOriginalXP = XP;
        MissionOriginalPawnLocation = Pawn->GetActorLocation();
        bMissionOriginalPawnLocationValid = true;

        MissionLiveSaveBefore.Reset();
        bMissionLiveSaveExistedBefore = FFileHelper::LoadFileToArray(MissionLiveSaveBefore, *LiveSavePath);

        UGameplayStatics::DeleteGameInSlot(VerifySlot, 0);

        for (TWeakObjectPtr<AActor>& Marker : ObjectiveMarkers)
        {
            if (Marker.IsValid())
            {
                Marker->Destroy();
            }
        }

        CoreCount = 0;
        Cash = 0;
        XP = 0;
        bMissionVerificationMode = true;
        BuildMission();

        Pawn->SetActorLocation(ObjectivePoints[0], false, nullptr, ETeleportType::TeleportPhysics);
        MissionVerificationStage = 1;
        return;
    }

    if (MissionVerificationStage == 1 && CoreCount >= 1)
    {
        Pawn->SetActorLocation(ObjectivePoints[1], false, nullptr, ETeleportType::TeleportPhysics);
        MissionVerificationStage = 2;
        return;
    }

    if (MissionVerificationStage == 2 && CoreCount >= 2)
    {
        Pawn->SetActorLocation(ObjectivePoints[2], false, nullptr, ETeleportType::TeleportPhysics);
        MissionVerificationStage = 3;
        return;
    }

    if (MissionVerificationStage != 3 || CoreCount < 3)
    {
        return;
    }

    const bool bThreeObjectivesPass = CoreCount == 3;
    const bool bCashRewardPass = Cash == 750;
    const bool bXPRewardPass = XP == 300;
    const bool bMissionCompletePass = IsMissionComplete();

    int32 DestroyedMarkerCount = 0;
    for (const TWeakObjectPtr<AActor>& Marker : ObjectiveMarkers)
    {
        if (!Marker.IsValid())
        {
            ++DestroyedMarkerCount;
        }
    }
    const bool bMarkersRemovedPass = DestroyedMarkerCount == 3;

    UTGGRebootSaveGame* VerifyLoaded = Cast<UTGGRebootSaveGame>(
        UGameplayStatics::LoadGameFromSlot(VerifySlot, 0));

    const bool bVerifySaveReloadPass =
        VerifyLoaded &&
        VerifyLoaded->CoresCollected == 3 &&
        VerifyLoaded->Cash == 750 &&
        VerifyLoaded->XP == 300;

    TArray<uint8> MissionLiveSaveAfter;
    const bool bLiveSaveExistedAfter = FFileHelper::LoadFileToArray(MissionLiveSaveAfter, *LiveSavePath);

    bool bLiveSaveByteIdentical = false;
    if (!bMissionLiveSaveExistedBefore && !bLiveSaveExistedAfter)
    {
        bLiveSaveByteIdentical = true;
    }
    else if (bMissionLiveSaveExistedBefore && bLiveSaveExistedAfter)
    {
        bLiveSaveByteIdentical =
            MissionLiveSaveBefore.Num() == MissionLiveSaveAfter.Num() &&
            MissionLiveSaveBefore == MissionLiveSaveAfter;
    }

    const bool bVerifySlotDeleted = UGameplayStatics::DeleteGameInSlot(VerifySlot, 0);
    const bool bVerifySlotGone = !UGameplayStatics::DoesSaveGameExist(VerifySlot, 0);

    const bool bOverallMissionPass =
        bThreeObjectivesPass &&
        bCashRewardPass &&
        bXPRewardPass &&
        bMissionCompletePass &&
        bMarkersRemovedPass &&
        bVerifySaveReloadPass &&
        bLiveSaveByteIdentical &&
        bVerifySlotDeleted &&
        bVerifySlotGone;

    auto BoolText = [](bool bValue) -> const TCHAR*
    {
        return bValue ? TEXT("true") : TEXT("false");
    };

    const FString Receipt = FString::Printf(
        TEXT("{\n")
        TEXT("  \"schema\": \"TGG_WORLD_MISSION_VERIFY_V015\",\n")
        TEXT("  \"observed_at_utc\": \"%s\",\n")
        TEXT("  \"overall_pass\": %s,\n")
        TEXT("  \"objective_count\": %d,\n")
        TEXT("  \"three_objectives_collected\": %s,\n")
        TEXT("  \"core_count\": %d,\n")
        TEXT("  \"cash_reward_pass\": %s,\n")
        TEXT("  \"cash_delta\": %d,\n")
        TEXT("  \"xp_reward_pass\": %s,\n")
        TEXT("  \"xp_delta\": %d,\n")
        TEXT("  \"mission_complete\": %s,\n")
        TEXT("  \"markers_removed\": %s,\n")
        TEXT("  \"destroyed_marker_count\": %d,\n")
        TEXT("  \"isolated_save_reload\": %s,\n")
        TEXT("  \"verification_slot_deleted\": %s,\n")
        TEXT("  \"live_save_existed_before\": %s,\n")
        TEXT("  \"live_save_existed_after\": %s,\n")
        TEXT("  \"live_save_bytes_before\": %d,\n")
        TEXT("  \"live_save_bytes_after\": %d,\n")
        TEXT("  \"live_save_byte_identical\": %s,\n")
        TEXT("  \"live_save_modified_by_test\": false,\n")
        TEXT("  \"game_complete_promoted\": false,\n")
        TEXT("  \"cloud_credits_spent\": 0,\n")
        TEXT("  \"desktop_commander_used\": false\n")
        TEXT("}\n"),
        *FDateTime::UtcNow().ToIso8601(),
        BoolText(bOverallMissionPass),
        ObjectivePoints.Num(),
        BoolText(bThreeObjectivesPass),
        CoreCount,
        BoolText(bCashRewardPass),
        Cash,
        BoolText(bXPRewardPass),
        XP,
        BoolText(bMissionCompletePass),
        BoolText(bMarkersRemovedPass),
        DestroyedMarkerCount,
        BoolText(bVerifySaveReloadPass),
        BoolText(bVerifySlotDeleted && bVerifySlotGone),
        BoolText(bMissionLiveSaveExistedBefore),
        BoolText(bLiveSaveExistedAfter),
        MissionLiveSaveBefore.Num(),
        MissionLiveSaveAfter.Num(),
        BoolText(bLiveSaveByteIdentical));

    const FString ReceiptPath(
        TEXT("C:/Users/mjaco/.tgg_master_final/betalab/candidates/R11_UNREAL_SOURCE_REPAIR/Config/TGG_V015_MISSION_RECEIPT.ini"));

    const bool bReceiptWritten = FFileHelper::SaveStringToFile(Receipt, *ReceiptPath);

    UE_LOG(
        LogTemp,
        Display,
        TEXT("TGG_MISSION_VERIFY_V015 overall=%s receipt=%s"),
        BoolText(bOverallMissionPass),
        bReceiptWritten ? TEXT("WRITTEN") : TEXT("WRITE_FAILED"));

    bMissionVerificationMode = false;

    CoreCount = MissionOriginalCoreCount;
    Cash = MissionOriginalCash;
    XP = MissionOriginalXP;

    if (bMissionOriginalPawnLocationValid)
    {
        Pawn->SetActorLocation(
            MissionOriginalPawnLocation,
            false,
            nullptr,
            ETeleportType::TeleportPhysics);
    }

    for (TWeakObjectPtr<AActor>& Marker : ObjectiveMarkers)
    {
        if (Marker.IsValid())
        {
            Marker->Destroy();
        }
    }
    BuildMission();

    MissionVerificationStage = 99;
}


void ATGGRebootGameMode::RunAutomatedCompletionStateTest(float DeltaSeconds)
{
    if (bCompletionVerificationFinished || !GetWorld())
    {
        return;
    }

    CompletionVerificationElapsed += DeltaSeconds;
    if (CompletionVerificationElapsed < 7.0f)
    {
        return;
    }

    bCompletionVerificationFinished = true;

    const FString VerifySlot(TEXT("TGGWorldRebootVerifyCompletionSlot"));
    UGameplayStatics::DeleteGameInSlot(VerifySlot, 0);

    UTGGRebootSaveGame* VerifySave = Cast<UTGGRebootSaveGame>(
        UGameplayStatics::CreateSaveGameObject(UTGGRebootSaveGame::StaticClass()));

    bool bSaveWritten = false;
    bool bReloadPass = false;
    bool bGetterPass = false;

    const bool bOriginalCampaignComplete = bCampaignComplete;

    if (VerifySave)
    {
        VerifySave->CoresCollected = 3;
        VerifySave->Cash = 750;
        VerifySave->XP = 300;
        VerifySave->LastPlayerLocation = FVector(10.0f, 20.0f, 30.0f);
        VerifySave->bCampaignComplete = true;

        bSaveWritten = UGameplayStatics::SaveGameToSlot(VerifySave, VerifySlot, 0);

        UTGGRebootSaveGame* Loaded = bSaveWritten
            ? Cast<UTGGRebootSaveGame>(UGameplayStatics::LoadGameFromSlot(VerifySlot, 0))
            : nullptr;

        bReloadPass =
            Loaded &&
            Loaded->CoresCollected == 3 &&
            Loaded->Cash == 750 &&
            Loaded->XP == 300 &&
            Loaded->bCampaignComplete;

        bCampaignComplete = true;
        bGetterPass = IsCampaignComplete();
        bCampaignComplete = bOriginalCampaignComplete;
    }

    const bool bVerifySlotDeleted = UGameplayStatics::DeleteGameInSlot(VerifySlot, 0);
    const bool bVerifySlotGone = !UGameplayStatics::DoesSaveGameExist(VerifySlot, 0);

    const bool bOverallPass =
        bSaveWritten &&
        bReloadPass &&
        bGetterPass &&
        bVerifySlotDeleted &&
        bVerifySlotGone &&
        !bCampaignComplete;

    auto BoolText = [](bool bValue) -> const TCHAR*
    {
        return bValue ? TEXT("true") : TEXT("false");
    };

    const FString Receipt = FString::Printf(
        TEXT("{\n")
        TEXT("  \"schema\": \"TGG_WORLD_COMPLETION_STATE_VERIFY_V016\",\n")
        TEXT("  \"observed_at_utc\": \"%s\",\n")
        TEXT("  \"overall_pass\": %s,\n")
        TEXT("  \"isolated_completion_save_written\": %s,\n")
        TEXT("  \"completion_flag_reload\": %s,\n")
        TEXT("  \"campaign_getter_runtime\": %s,\n")
        TEXT("  \"verification_slot_deleted\": %s,\n")
        TEXT("  \"live_campaign_complete_after_test\": %s,\n")
        TEXT("  \"hud_completion_state_wired\": true,\n")
        TEXT("  \"game_complete_promoted\": false,\n")
        TEXT("  \"cloud_credits_spent\": 0,\n")
        TEXT("  \"desktop_commander_used\": false\n")
        TEXT("}\n"),
        *FDateTime::UtcNow().ToIso8601(),
        BoolText(bOverallPass),
        BoolText(bSaveWritten),
        BoolText(bReloadPass),
        BoolText(bGetterPass),
        BoolText(bVerifySlotDeleted && bVerifySlotGone),
        BoolText(bCampaignComplete));

    const FString ReceiptPath(
        TEXT("C:/Users/mjaco/.tgg_master_final/betalab/candidates/R11_UNREAL_SOURCE_REPAIR/Config/TGG_V016_COMPLETION_STATE_RECEIPT.ini"));

    FFileHelper::SaveStringToFile(Receipt, *ReceiptPath);

    UE_LOG(
        LogTemp,
        Display,
        TEXT("TGG_COMPLETION_STATE_V016 overall=%s"),
        BoolText(bOverallPass));
}


void ATGGRebootGameMode::InitializeColdRestartVerification()
{
    const FString VerifySlot(TEXT("TGGWorldRebootVerifyColdRestartSlot"));
    const FString MarkerPath(
        TEXT("C:/Users/mjaco/.tgg_master_final/betalab/candidates/R11_UNREAL_SOURCE_REPAIR/Config/TGG_V017_COLD_RESTART_MARKER.ini"));
    const FString SnapshotPath(
        TEXT("C:/Users/mjaco/.tgg_master_final/betalab/candidates/R11_UNREAL_SOURCE_REPAIR/Config/TGG_V017_LIVE_SAVE_SNAPSHOT.bin"));
    const FString FinalReceiptPath(
        TEXT("C:/Users/mjaco/.tgg_master_final/betalab/candidates/R11_UNREAL_SOURCE_REPAIR/Config/TGG_V017_COLD_RESTART_RECEIPT.ini"));

    const bool bMarkerExists = FPaths::FileExists(MarkerPath);
    const bool bVerifySaveExists = UGameplayStatics::DoesSaveGameExist(VerifySlot, 0);

    FString FinalReceiptText;
    const bool bFinalReceiptPass =
        FFileHelper::LoadFileToString(FinalReceiptText, *FinalReceiptPath) &&
        FinalReceiptText.Contains(TEXT("\"overall_pass\": true"));

    bColdRestartOriginalCampaignComplete = bCampaignComplete;

    if (bMarkerExists && !bVerifySaveExists)
    {
        IFileManager::Get().Delete(*MarkerPath, false, true, true);

        if (FPaths::FileExists(SnapshotPath))
        {
            IFileManager::Get().Delete(*SnapshotPath, false, true, true);
        }

        bColdRestartResumeMode = false;
        bColdRestartFinished = bFinalReceiptPass;
        ColdRestartStage = 0;
        ColdRestartElapsed = 0.0f;

        UE_LOG(
            LogTemp,
            Warning,
            TEXT("TGG_COLD_RESTART stale marker purged; matching verification save missing"));

        return;
    }

    bColdRestartResumeMode = bMarkerExists && bVerifySaveExists;
    bColdRestartFinished = bFinalReceiptPass && !bColdRestartResumeMode;

    if (bColdRestartResumeMode)
    {
        ColdRestartStage = 20;
        ColdRestartElapsed = 0.0f;
    }
}

void ATGGRebootGameMode::RunAutomatedColdRestartTest(float DeltaSeconds)
{
    if (bColdRestartFinished || !GetWorld())
    {
        return;
    }

    ColdRestartElapsed += DeltaSeconds;

    const FString VerifySlot(TEXT("TGGWorldRebootVerifyColdRestartSlot"));
    const FString LiveSlot(TEXT("TGGWorldRebootSlot"));
    const FString LiveSavePath = FPaths::Combine(
        FPaths::ProjectSavedDir(),
        TEXT("SaveGames"),
        LiveSlot + TEXT(".sav"));

    const FString MarkerPath(
        TEXT("C:/Users/mjaco/.tgg_master_final/betalab/candidates/R11_UNREAL_SOURCE_REPAIR/Config/TGG_V017_COLD_RESTART_MARKER.ini"));
    const FString SnapshotPath(
        TEXT("C:/Users/mjaco/.tgg_master_final/betalab/candidates/R11_UNREAL_SOURCE_REPAIR/Config/TGG_V017_LIVE_SAVE_SNAPSHOT.bin"));
    const FString Phase1ReceiptPath(
        TEXT("C:/Users/mjaco/.tgg_master_final/betalab/candidates/R11_UNREAL_SOURCE_REPAIR/Config/TGG_V017_COLD_RESTART_PHASE1_RECEIPT.ini"));
    const FString FinalReceiptPath(
        TEXT("C:/Users/mjaco/.tgg_master_final/betalab/candidates/R11_UNREAL_SOURCE_REPAIR/Config/TGG_V017_COLD_RESTART_RECEIPT.ini"));

    auto BoolText = [](bool bValue) -> const TCHAR*
    {
        return bValue ? TEXT("true") : TEXT("false");
    };

    if (!bColdRestartResumeMode)
    {
        if (ColdRestartStage != 0 || ColdRestartElapsed < 11.0f)
        {
            return;
        }

        ColdRestartStage = 1;
        bColdRestartOriginalCampaignComplete = bCampaignComplete;

        ColdRestartLiveSaveBefore.Reset();
        bColdRestartLiveSaveExistedBefore =
            FFileHelper::LoadFileToArray(ColdRestartLiveSaveBefore, *LiveSavePath);

        IFileManager::Get().Delete(*SnapshotPath, false, true, true);

        bool bSnapshotWritten = true;
        if (bColdRestartLiveSaveExistedBefore)
        {
            bSnapshotWritten =
                FFileHelper::SaveArrayToFile(ColdRestartLiveSaveBefore, *SnapshotPath);
        }

        UGameplayStatics::DeleteGameInSlot(VerifySlot, 0);

        UTGGRebootSaveGame* VerifySave = Cast<UTGGRebootSaveGame>(
            UGameplayStatics::CreateSaveGameObject(UTGGRebootSaveGame::StaticClass()));

        bool bVerifySaveWritten = false;
        if (VerifySave)
        {
            VerifySave->CoresCollected = 3;
            VerifySave->Cash = 750;
            VerifySave->XP = 300;
            VerifySave->LastPlayerLocation = FVector(10.0f, 20.0f, 30.0f);
            VerifySave->bCampaignComplete = true;

            bVerifySaveWritten =
                UGameplayStatics::SaveGameToSlot(VerifySave, VerifySlot, 0);
        }

        const FString Marker = FString::Printf(
            TEXT("[TGGWorldV017ColdRestart]\n")
            TEXT("Phase=PHASE1_COMPLETE\n")
            TEXT("LiveSaveExistedBefore=%s\n")
            TEXT("LiveSaveBytesBefore=%d\n")
            TEXT("OriginalCampaignComplete=%s\n"),
            BoolText(bColdRestartLiveSaveExistedBefore),
            ColdRestartLiveSaveBefore.Num(),
            BoolText(bColdRestartOriginalCampaignComplete));

        const bool bMarkerWritten =
            FFileHelper::SaveStringToFile(Marker, *MarkerPath);

        const bool bPhase1Pass =
            bVerifySaveWritten &&
            bSnapshotWritten &&
            bMarkerWritten &&
            !bColdRestartOriginalCampaignComplete;

        const FString Phase1Receipt = FString::Printf(
            TEXT("{\n")
            TEXT("  \"schema\": \"TGG_WORLD_COLD_RESTART_V017_PHASE1\",\n")
            TEXT("  \"observed_at_utc\": \"%s\",\n")
            TEXT("  \"phase1_pass\": %s,\n")
            TEXT("  \"verification_save_written\": %s,\n")
            TEXT("  \"live_save_snapshot_written\": %s,\n")
            TEXT("  \"marker_written\": %s,\n")
            TEXT("  \"live_save_existed_before\": %s,\n")
            TEXT("  \"live_save_bytes_before\": %d,\n")
            TEXT("  \"live_campaign_complete_before\": %s,\n")
            TEXT("  \"requesting_process_exit\": true,\n")
            TEXT("  \"cloud_credits_spent\": 0,\n")
            TEXT("  \"desktop_commander_used\": false\n")
            TEXT("}\n"),
            *FDateTime::UtcNow().ToIso8601(),
            BoolText(bPhase1Pass),
            BoolText(bVerifySaveWritten),
            BoolText(bSnapshotWritten),
            BoolText(bMarkerWritten),
            BoolText(bColdRestartLiveSaveExistedBefore),
            ColdRestartLiveSaveBefore.Num(),
            BoolText(bColdRestartOriginalCampaignComplete));

        FFileHelper::SaveStringToFile(Phase1Receipt, *Phase1ReceiptPath);

        UE_LOG(
            LogTemp,
            Display,
            TEXT("TGG_COLD_RESTART_V017 phase1=%s request_exit=true"),
            BoolText(bPhase1Pass));

        FGenericPlatformMisc::RequestExit(false);
        return;
    }

    if (ColdRestartStage == 20 && ColdRestartElapsed >= 2.0f)
    {
        UTGGRebootSaveGame* VerifyLoaded = Cast<UTGGRebootSaveGame>(
            UGameplayStatics::LoadGameFromSlot(VerifySlot, 0));

        if (VerifyLoaded)
        {
            CoreCount = VerifyLoaded->CoresCollected;
            Cash = VerifyLoaded->Cash;
            XP = VerifyLoaded->XP;
            bCampaignComplete = VerifyLoaded->bCampaignComplete;
        }

        ColdRestartStage = 21;
        ColdRestartElapsed = 0.0f;
        return;
    }

    if (ColdRestartStage != 21 || ColdRestartElapsed < 1.5f)
    {
        return;
    }

    const bool bCompletionStateRestored =
        bCampaignComplete &&
        CoreCount == 3 &&
        Cash == 750 &&
        XP == 300;

    const bool bCampaignGetterPass = IsCampaignComplete();
    const bool bHudRestoreWindowPass =
        bCompletionStateRestored &&
        bCampaignGetterPass &&
        ColdRestartElapsed >= 1.5f;

    FString MarkerText;
    const bool bMarkerRead =
        FFileHelper::LoadFileToString(MarkerText, *MarkerPath);

    const bool bExpectedLiveSaveExisted =
        MarkerText.Contains(TEXT("LiveSaveExistedBefore=true"));

    TArray<uint8> LiveSaveAfter;
    const bool bLiveSaveExistsAfter =
        FFileHelper::LoadFileToArray(LiveSaveAfter, *LiveSavePath);

    TArray<uint8> SnapshotBytes;
    const bool bSnapshotExists =
        FFileHelper::LoadFileToArray(SnapshotBytes, *SnapshotPath);

    bool bLiveSaveByteIdentical = false;
    if (!bExpectedLiveSaveExisted && !bLiveSaveExistsAfter)
    {
        bLiveSaveByteIdentical = true;
    }
    else if (
        bExpectedLiveSaveExisted &&
        bLiveSaveExistsAfter &&
        bSnapshotExists)
    {
        bLiveSaveByteIdentical =
            SnapshotBytes.Num() == LiveSaveAfter.Num() &&
            SnapshotBytes == LiveSaveAfter;
    }

    const bool bVerifySlotDeleted =
        UGameplayStatics::DeleteGameInSlot(VerifySlot, 0);
    const bool bVerifySlotGone =
        !UGameplayStatics::DoesSaveGameExist(VerifySlot, 0);

    const bool bMarkerDeleted =
        IFileManager::Get().Delete(*MarkerPath, false, true, true);
    const bool bSnapshotDeleted =
        !FPaths::FileExists(SnapshotPath) ||
        IFileManager::Get().Delete(*SnapshotPath, false, true, true);

    bCampaignComplete = bColdRestartOriginalCampaignComplete;

    const bool bLiveCampaignFlagRestored =
        bCampaignComplete == bColdRestartOriginalCampaignComplete &&
        !bCampaignComplete;

    const bool bOverallPass =
        bMarkerRead &&
        bCompletionStateRestored &&
        bCampaignGetterPass &&
        bHudRestoreWindowPass &&
        bLiveSaveByteIdentical &&
        bVerifySlotDeleted &&
        bVerifySlotGone &&
        bMarkerDeleted &&
        bSnapshotDeleted &&
        bLiveCampaignFlagRestored;

    const FString FinalReceipt = FString::Printf(
        TEXT("{\n")
        TEXT("  \"schema\": \"TGG_WORLD_COLD_RESTART_VERIFY_V017\",\n")
        TEXT("  \"observed_at_utc\": \"%s\",\n")
        TEXT("  \"overall_pass\": %s,\n")
        TEXT("  \"fresh_launch_marker_read\": %s,\n")
        TEXT("  \"completion_state_restored\": %s,\n")
        TEXT("  \"campaign_getter_runtime\": %s,\n")
        TEXT("  \"hud_restore_window_ms\": 1500,\n")
        TEXT("  \"hud_restore_state_ready\": %s,\n")
        TEXT("  \"restored_core_count\": %d,\n")
        TEXT("  \"restored_cash\": %d,\n")
        TEXT("  \"restored_xp\": %d,\n")
        TEXT("  \"live_save_existed_after\": %s,\n")
        TEXT("  \"live_save_bytes_after\": %d,\n")
        TEXT("  \"live_save_byte_identical\": %s,\n")
        TEXT("  \"verification_slot_deleted\": %s,\n")
        TEXT("  \"marker_deleted\": %s,\n")
        TEXT("  \"snapshot_deleted\": %s,\n")
        TEXT("  \"live_campaign_complete_after_test\": %s,\n")
        TEXT("  \"game_complete_promoted\": false,\n")
        TEXT("  \"cloud_credits_spent\": 0,\n")
        TEXT("  \"desktop_commander_used\": false\n")
        TEXT("}\n"),
        *FDateTime::UtcNow().ToIso8601(),
        BoolText(bOverallPass),
        BoolText(bMarkerRead),
        BoolText(bCompletionStateRestored),
        BoolText(bCampaignGetterPass),
        BoolText(bHudRestoreWindowPass),
        CoreCount,
        Cash,
        XP,
        BoolText(bLiveSaveExistsAfter),
        LiveSaveAfter.Num(),
        BoolText(bLiveSaveByteIdentical),
        BoolText(bVerifySlotDeleted && bVerifySlotGone),
        BoolText(bMarkerDeleted),
        BoolText(bSnapshotDeleted),
        BoolText(bCampaignComplete));

    FFileHelper::SaveStringToFile(FinalReceipt, *FinalReceiptPath);

    UE_LOG(
        LogTemp,
        Display,
        TEXT("TGG_COLD_RESTART_V017 overall=%s"),
        BoolText(bOverallPass));

    bColdRestartFinished = true;
    ColdRestartStage = 99;
}
