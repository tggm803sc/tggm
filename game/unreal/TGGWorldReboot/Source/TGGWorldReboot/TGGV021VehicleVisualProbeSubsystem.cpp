#include "TGGV021VehicleVisualProbeSubsystem.h"
#include "TextureResource.h"

#include "TGGRebootVehicle.h"
#include "Components/LightComponent.h"
#include "Components/PointLightComponent.h"
#include "Components/SceneCaptureComponent2D.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/DirectionalLight.h"
#include "Engine/PointLight.h"
#include "Engine/SceneCapture2D.h"
#include "Engine/TextureRenderTarget2D.h"
#include "Engine/World.h"
#include "EngineUtils.h"
#include "Misc/FileHelper.h"

void UTGGV021VehicleVisualProbeSubsystem::OnWorldBeginPlay(UWorld& InWorld)
{
    Super::OnWorldBeginPlay(InWorld);

    if (!InWorld.IsGameWorld())
    {
        return;
    }

    InWorld.GetTimerManager().SetTimer(
        ProbeTimer,
        this,
        &UTGGV021VehicleVisualProbeSubsystem::CaptureVehicleProof,
        6.0f,
        false);
}

void UTGGV021VehicleVisualProbeSubsystem::CaptureVehicleProof()
{
    const FString ReceiptPath =
        TEXT("C:/Users/mjaco/.tgg_master_final/betalab/candidates/R11_UNREAL_SOURCE_REPAIR/Config/TGG_V021_VEHICLE_PIXEL_QA_RECEIPT.ini");

    UWorld* World = GetWorld();
    if (!World)
    {
        FFileHelper::SaveStringToFile(
            TEXT("[TGGWorldV021VehiclePixelQA]\nSchema=TGG_WORLD_V021_VEHICLE_PIXEL_QA_V1\nOverallPass=false\nReason=NO_WORLD\n"),
            *ReceiptPath,
            FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM);
        return;
    }

    ATGGRebootVehicle* TargetVehicle = nullptr;
    int32 VehicleCount = 0;
    for (TActorIterator<ATGGRebootVehicle> It(World); It; ++It)
    {
        ++VehicleCount;
        if (!TargetVehicle)
        {
            TargetVehicle = *It;
        }
    }

    if (!TargetVehicle)
    {
        FFileHelper::SaveStringToFile(
            TEXT("[TGGWorldV021VehiclePixelQA]\nSchema=TGG_WORLD_V021_VEHICLE_PIXEL_QA_V1\nOverallPass=false\nReason=NO_VEHICLE_ACTOR\nVehicleCount=0\n"),
            *ReceiptPath,
            FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM);
        return;
    }

    TArray<UStaticMeshComponent*> MeshComponents;
    TargetVehicle->GetComponents<UStaticMeshComponent>(MeshComponents);

    static const TCHAR* ExpectedParts[] =
    {
        TEXT("Body"), TEXT("Hood"), TEXT("Trunk"), TEXT("Cabin"),
        TEXT("Windshield"), TEXT("RearGlass"), TEXT("LeftWindow"), TEXT("RightWindow"),
        TEXT("FrontLeftWheel"), TEXT("FrontRightWheel"), TEXT("RearLeftWheel"), TEXT("RearRightWheel"),
        TEXT("ChassisPlate"), TEXT("HydraulicFrontAnchor"), TEXT("HydraulicRearAnchor"),
        TEXT("FrontBumper"), TEXT("RearBumper"), TEXT("LeftChromeRail"), TEXT("RightChromeRail"),
        TEXT("LeftSideSkirt"), TEXT("RightSideSkirt"), TEXT("FrontLightBar"), TEXT("RearLightBar"),
        TEXT("LeftHeadlamp"), TEXT("RightHeadlamp"), TEXT("LeftTailLamp"), TEXT("RightTailLamp")
    };

    int32 ExpectedPartsFound = 0;
    FString ComponentNames;
    for (UStaticMeshComponent* Component : MeshComponents)
    {
        if (!Component)
        {
            continue;
        }

        const FString Name = Component->GetName();
        if (!ComponentNames.IsEmpty())
        {
            ComponentNames += TEXT(",");
        }
        ComponentNames += Name;

        for (const TCHAR* Expected : ExpectedParts)
        {
            if (Name == Expected)
            {
                ++ExpectedPartsFound;
                break;
            }
        }
    }

    constexpr int32 CaptureW = 1024;
    constexpr int32 CaptureH = 576;
    constexpr int32 SampleW = 128;
    constexpr int32 SampleH = 72;

    const FVector VehicleLocation = TargetVehicle->GetActorLocation();
    const FVector Forward = TargetVehicle->GetActorForwardVector();
    const FVector Right = TargetVehicle->GetActorRightVector();
    const FVector Up = TargetVehicle->GetActorUpVector();

    const FVector CameraLocation =
        VehicleLocation - Forward * 650.0f + Right * 430.0f + Up * 260.0f;
    const FVector CameraTarget = VehicleLocation + Up * 35.0f;

    FActorSpawnParameters Params;
    Params.SpawnCollisionHandlingOverride = ESpawnActorCollisionHandlingMethod::AlwaysSpawn;

    ASceneCapture2D* CaptureActor = World->SpawnActor<ASceneCapture2D>(
        ASceneCapture2D::StaticClass(),
        CameraLocation,
        (CameraTarget - CameraLocation).Rotation(),
        Params);

    ADirectionalLight* QALight = World->SpawnActor<ADirectionalLight>(
        ADirectionalLight::StaticClass(),
        VehicleLocation + Up * 900.0f,
        FRotator(-40.0f, -30.0f, 0.0f),
        Params);

    if (QALight && QALight->GetLightComponent())
    {
        QALight->GetLightComponent()->SetIntensity(5.0f);
        QALight->GetLightComponent()->SetLightColor(FLinearColor::White);
    }

    APointLight* FillLight = World->SpawnActor<APointLight>(
        APointLight::StaticClass(),
        CameraLocation + Up * 120.0f,
        FRotator::ZeroRotator,
        Params);

    if (FillLight)
    {
        if (UPointLightComponent* Point = Cast<UPointLightComponent>(FillLight->GetLightComponent()))
        {
            Point->SetIntensity(42000.0f);
            Point->SetAttenuationRadius(2400.0f);
            Point->SetLightColor(FLinearColor::White);
        }
    }

    UTextureRenderTarget2D* RenderTarget = NewObject<UTextureRenderTarget2D>(this);
    if (!CaptureActor || !CaptureActor->GetCaptureComponent2D() || !RenderTarget)
    {
        if (CaptureActor) CaptureActor->Destroy();
        if (QALight) QALight->Destroy();
        if (FillLight) FillLight->Destroy();

        FFileHelper::SaveStringToFile(
            TEXT("[TGGWorldV021VehiclePixelQA]\nSchema=TGG_WORLD_V021_VEHICLE_PIXEL_QA_V1\nOverallPass=false\nReason=SCENE_CAPTURE_SETUP_FAILED\n"),
            *ReceiptPath,
            FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM);
        return;
    }

    RenderTarget->RenderTargetFormat = ETextureRenderTargetFormat::RTF_RGBA8;
    RenderTarget->ClearColor = FLinearColor::Black;
    RenderTarget->InitAutoFormat(CaptureW, CaptureH);
    RenderTarget->UpdateResourceImmediate(true);

    USceneCaptureComponent2D* Capture = CaptureActor->GetCaptureComponent2D();
    Capture->TextureTarget = RenderTarget;
    Capture->CaptureSource = ESceneCaptureSource::SCS_FinalColorLDR;
    Capture->FOVAngle = 55.0f;
    Capture->bCaptureEveryFrame = false;
    Capture->bCaptureOnMovement = false;
    Capture->CaptureScene();

    FTextureRenderTargetResource* Resource = RenderTarget->GameThread_GetRenderTargetResource();
    TArray<FColor> Pixels;
    const bool bReadOk = Resource && Resource->ReadPixels(Pixels);

    if (!bReadOk || Pixels.Num() != CaptureW * CaptureH)
    {
        CaptureActor->Destroy();
        if (QALight) QALight->Destroy();
        if (FillLight) FillLight->Destroy();

        const FString Fail = FString::Printf(
            TEXT("[TGGWorldV021VehiclePixelQA]\n")
            TEXT("Schema=TGG_WORLD_V021_VEHICLE_PIXEL_QA_V1\n")
            TEXT("OverallPass=false\n")
            TEXT("Reason=SCENE_CAPTURE_READ_FAILED\n")
            TEXT("VehicleCount=%d\n")
            TEXT("ExpectedPartsFound=%d\n")
            TEXT("ExpectedPartsRequired=%d\n")
            TEXT("PixelCount=%d\n"),
            VehicleCount,
            ExpectedPartsFound,
            UE_ARRAY_COUNT(ExpectedParts),
            Pixels.Num());

        FFileHelper::SaveStringToFile(Fail, *ReceiptPath, FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM);
        return;
    }

    double Sum = 0.0;
    double SumSq = 0.0;
    int32 NonBlack = 0;

    for (const FColor& C : Pixels)
    {
        const double Luma = 0.2126 * C.R + 0.7152 * C.G + 0.0722 * C.B;
        Sum += Luma;
        SumSq += Luma * Luma;

        if (C.R > 16 || C.G > 16 || C.B > 16)
        {
            ++NonBlack;
        }
    }

    const double Count = static_cast<double>(Pixels.Num());
    const double Mean = Sum / Count;
    const double Variance = FMath::Max(0.0, (SumSq / Count) - (Mean * Mean));
    const double StdDev = FMath::Sqrt(Variance);
    const double NonBlackFraction = static_cast<double>(NonBlack) / Count;

    FString PixelHex;
    PixelHex.Reserve(SampleW * SampleH * 6);

    for (int32 SY = 0; SY < SampleH; ++SY)
    {
        const int32 SourceY = FMath::Clamp((SY * CaptureH) / SampleH, 0, CaptureH - 1);
        for (int32 SX = 0; SX < SampleW; ++SX)
        {
            const int32 SourceX = FMath::Clamp((SX * CaptureW) / SampleW, 0, CaptureW - 1);
            const FColor& C = Pixels[SourceY * CaptureW + SourceX];
            PixelHex += FString::Printf(TEXT("%02X%02X%02X"), C.R, C.G, C.B);
        }
    }

    const bool bPass =
        VehicleCount > 0 &&
        ExpectedPartsFound == UE_ARRAY_COUNT(ExpectedParts) &&
        NonBlackFraction > 0.02 &&
        StdDev > 3.0 &&
        PixelHex.Len() == SampleW * SampleH * 6;

    const FString Receipt = FString::Printf(
        TEXT("[TGGWorldV021VehiclePixelQA]\n")
        TEXT("Schema=TGG_WORLD_V021_VEHICLE_PIXEL_QA_V1\n")
        TEXT("OverallPass=%s\n")
        TEXT("CaptureMode=SceneCapture2D\n")
        TEXT("VehicleCount=%d\n")
        TEXT("TargetVehicle=%s\n")
        TEXT("MeshComponentCount=%d\n")
        TEXT("ExpectedPartsFound=%d\n")
        TEXT("ExpectedPartsRequired=%d\n")
        TEXT("VehicleLocation=%.2f,%.2f,%.2f\n")
        TEXT("CameraLocation=%.2f,%.2f,%.2f\n")
        TEXT("SourceWidth=%d\n")
        TEXT("SourceHeight=%d\n")
        TEXT("SampleWidth=%d\n")
        TEXT("SampleHeight=%d\n")
        TEXT("MeanLuma=%.4f\n")
        TEXT("LumaStdDev=%.4f\n")
        TEXT("NonBlackFraction=%.6f\n")
        TEXT("TemporaryQALights=true\n")
        TEXT("ProductionAssetMutation=false\n")
        TEXT("ComponentNames=%s\n")
        TEXT("PixelHex=%s\n"),
        bPass ? TEXT("true") : TEXT("false"),
        VehicleCount,
        *TargetVehicle->GetName(),
        MeshComponents.Num(),
        ExpectedPartsFound,
        UE_ARRAY_COUNT(ExpectedParts),
        VehicleLocation.X, VehicleLocation.Y, VehicleLocation.Z,
        CameraLocation.X, CameraLocation.Y, CameraLocation.Z,
        CaptureW, CaptureH,
        SampleW, SampleH,
        Mean, StdDev, NonBlackFraction,
        *ComponentNames,
        *PixelHex);

    FFileHelper::SaveStringToFile(Receipt, *ReceiptPath, FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM);

    CaptureActor->Destroy();
    if (QALight) QALight->Destroy();
    if (FillLight) FillLight->Destroy();

    UE_LOG(
        LogTemp,
        Display,
        TEXT("TGG_V021_VEHICLE_PIXEL_QA=%s vehicles=%d parts=%d/%d luma_stddev=%.3f nonblack=%.4f"),
        bPass ? TEXT("PASS") : TEXT("FAIL"),
        VehicleCount,
        ExpectedPartsFound,
        UE_ARRAY_COUNT(ExpectedParts),
        StdDev,
        NonBlackFraction);
}
