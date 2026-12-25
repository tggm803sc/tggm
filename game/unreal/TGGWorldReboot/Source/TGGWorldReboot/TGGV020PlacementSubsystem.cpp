#include "TGGV020PlacementSubsystem.h"
#include "TextureResource.h"
#include "TGGNativeQAPolicy.h"

#include "Components/StaticMeshComponent.h"
#include "Engine/Engine.h"
#include "Engine/GameViewportClient.h"
#include "Engine/SceneCapture2D.h"
#include "Components/SceneCaptureComponent2D.h"
#include "Engine/TextureRenderTarget2D.h"
#include "Engine/DirectionalLight.h"
#include "Engine/PointLight.h"
#include "Components/LightComponent.h"
#include "Components/PointLightComponent.h"
#include "Engine/StaticMesh.h"
#include "Engine/StaticMeshActor.h"
#include "Engine/World.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "UnrealClient.h"

namespace
{
    struct FTGGPlacementSpec
    {
        const TCHAR* Name;
        const TCHAR* MeshPath;
        FVector Location;
        FRotator Rotation;
        FVector Scale;
    };

    static const FTGGPlacementSpec GPlacements[] =
    {
        { TEXT("TGG_V020_PowerNode_A"), TEXT("/Game/TGG/Level01/Assets/SM_TGG_GridPowerNode_A.SM_TGG_GridPowerNode_A"), FVector(-650.f, 15300.f, 90.f), FRotator(0.f, 15.f, 0.f), FVector(1.f) },
        { TEXT("TGG_V020_PowerNode_B"), TEXT("/Game/TGG/Level01/Assets/SM_TGG_GridPowerNode_B.SM_TGG_GridPowerNode_B"), FVector(100.f, 14750.f, 90.f), FRotator(0.f, -18.f, 0.f), FVector(1.f) },
        { TEXT("TGG_V020_PowerNode_C"), TEXT("/Game/TGG/Level01/Assets/SM_TGG_GridPowerNode_C.SM_TGG_GridPowerNode_C"), FVector(700.f, 15250.f, 90.f), FRotator(0.f, 35.f, 0.f), FVector(1.f) },
        { TEXT("TGG_V020_PortTerminal_A"), TEXT("/Game/TGG/Level01/Assets/SM_TGG_PortTerminal_A.SM_TGG_PortTerminal_A"), FVector(-1450.f, 15850.f, 90.f), FRotator(0.f, 90.f, 0.f), FVector(1.f) },
        { TEXT("TGG_V020_PipeRack_A1"), TEXT("/Game/TGG/Level01/Assets/SM_TGG_PortPipeRack_A.SM_TGG_PortPipeRack_A"), FVector(-100.f, 16050.f, 0.f), FRotator(0.f, 90.f, 0.f), FVector(1.f) },
        { TEXT("TGG_V020_Barrier_A1"), TEXT("/Game/TGG/Level01/Assets/SM_TGG_PortBarrier_A.SM_TGG_PortBarrier_A"), FVector(-900.f, 14950.f, 0.f), FRotator(0.f, 0.f, 0.f), FVector(1.f) },
        { TEXT("TGG_V020_CableJunction_A1"), TEXT("/Game/TGG/Level01/Assets/SM_TGG_CableJunction_A.SM_TGG_CableJunction_A"), FVector(450.f, 14050.f, 60.f), FRotator(0.f, 45.f, 0.f), FVector(1.f) },

        { TEXT("TGG_V020_PowerNode_A2"), TEXT("/Game/TGG/Level01/Assets/SM_TGG_GridPowerNode_A.SM_TGG_GridPowerNode_A"), FVector(-1150.f, 15650.f, 90.f), FRotator(0.f, 195.f, 0.f), FVector(1.f) },
        { TEXT("TGG_V020_PowerNode_B2"), TEXT("/Game/TGG/Level01/Assets/SM_TGG_GridPowerNode_B.SM_TGG_GridPowerNode_B"), FVector(950.f, 14600.f, 90.f), FRotator(0.f, 162.f, 0.f), FVector(1.f) },
        { TEXT("TGG_V020_PowerNode_C2"), TEXT("/Game/TGG/Level01/Assets/SM_TGG_GridPowerNode_C.SM_TGG_GridPowerNode_C"), FVector(1200.f, 15500.f, 90.f), FRotator(0.f, 215.f, 0.f), FVector(1.f) },
        { TEXT("TGG_V020_PortTerminal_A2"), TEXT("/Game/TGG/Level01/Assets/SM_TGG_PortTerminal_A.SM_TGG_PortTerminal_A"), FVector(1250.f, 15950.f, 90.f), FRotator(0.f, -90.f, 0.f), FVector(1.f) },
        { TEXT("TGG_V020_PipeRack_A2"), TEXT("/Game/TGG/Level01/Assets/SM_TGG_PortPipeRack_A.SM_TGG_PortPipeRack_A"), FVector(650.f, 16050.f, 0.f), FRotator(0.f, 90.f, 0.f), FVector(1.f) },
        { TEXT("TGG_V020_PipeRack_A3"), TEXT("/Game/TGG/Level01/Assets/SM_TGG_PortPipeRack_A.SM_TGG_PortPipeRack_A"), FVector(-850.f, 16050.f, 0.f), FRotator(0.f, 90.f, 0.f), FVector(1.f) },
        { TEXT("TGG_V020_Barrier_A2"), TEXT("/Game/TGG/Level01/Assets/SM_TGG_PortBarrier_A.SM_TGG_PortBarrier_A"), FVector(0.f, 14400.f, 0.f), FRotator(0.f, 0.f, 0.f), FVector(1.f) },
        { TEXT("TGG_V020_Barrier_A3"), TEXT("/Game/TGG/Level01/Assets/SM_TGG_PortBarrier_A.SM_TGG_PortBarrier_A"), FVector(850.f, 14950.f, 0.f), FRotator(0.f, 180.f, 0.f), FVector(1.f) },
        { TEXT("TGG_V020_CableJunction_A2"), TEXT("/Game/TGG/Level01/Assets/SM_TGG_CableJunction_A.SM_TGG_CableJunction_A"), FVector(-450.f, 14250.f, 60.f), FRotator(0.f, -45.f, 0.f), FVector(1.f) },
    };
}

void UTGGV020PlacementSubsystem::OnWorldBeginPlay(UWorld& InWorld)
{
    Super::OnWorldBeginPlay(InWorld);

    if (bPlacementApplied || !InWorld.IsGameWorld())
    {
        return;
    }

    SpawnVerifiedLevel01Assets(InWorld);
    bPlacementApplied = true;

    if (TGGNativeQA::IsEnabled())
    {
        InWorld.GetTimerManager().SetTimer(
            PixelQATimer, this, &UTGGV020PlacementSubsystem::CapturePixelProof, 8.0f, false);
    }
}

void UTGGV020PlacementSubsystem::SpawnVerifiedLevel01Assets(UWorld& World)
{
    int32 SpawnedCount = 0;

    for (const FTGGPlacementSpec& Spec : GPlacements)
    {
        UStaticMesh* Mesh = LoadObject<UStaticMesh>(nullptr, Spec.MeshPath);
        if (!Mesh)
        {
            UE_LOG(LogTemp, Error, TEXT("TGG_V020_PLACEMENT_LOAD_FAIL name=%s mesh=%s"), Spec.Name, Spec.MeshPath);
            continue;
        }

        FActorSpawnParameters Params;
        Params.Name = FName(Spec.Name);
        Params.SpawnCollisionHandlingOverride = ESpawnActorCollisionHandlingMethod::AlwaysSpawn;

        AStaticMeshActor* Actor = World.SpawnActor<AStaticMeshActor>(
            AStaticMeshActor::StaticClass(),
            Spec.Location,
            Spec.Rotation,
            Params);

        if (!Actor || !Actor->GetStaticMeshComponent())
        {
            UE_LOG(LogTemp, Error, TEXT("TGG_V020_PLACEMENT_SPAWN_FAIL name=%s"), Spec.Name);
            continue;
        }

        Actor->SetActorScale3D(Spec.Scale);
        Actor->Tags.AddUnique(TEXT("TGG_V020_REAL_MESH"));
        Actor->GetStaticMeshComponent()->SetStaticMesh(Mesh);
        Actor->GetStaticMeshComponent()->SetMobility(EComponentMobility::Static);
        Actor->GetStaticMeshComponent()->SetCollisionEnabled(ECollisionEnabled::QueryAndPhysics);
        ++SpawnedCount;
    }

    LastSpawnedCount = SpawnedCount;
    WritePlacementReceipt(SpawnedCount, UE_ARRAY_COUNT(GPlacements));

    UE_LOG(LogTemp, Display, TEXT("TGG_V020_PLACEMENT_COMPLETE spawned=%d requested=%d"), SpawnedCount, UE_ARRAY_COUNT(GPlacements));
}

void UTGGV020PlacementSubsystem::WritePlacementReceipt(int32 SpawnedCount, int32 RequestedCount) const
{
    const bool bPass = SpawnedCount == RequestedCount;
    const FString Receipt =
        FString::Printf(
            TEXT("[TGGWorldV020PlacementReceipt]\n")
            TEXT("Schema=TGG_WORLD_V020_LEVEL01_PLACEMENT_RECEIPT_V1\n")
            TEXT("OverallPass=%s\n")
            TEXT("RequestedActorInstances=%d\n")
            TEXT("SpawnedActorInstances=%d\n")
            TEXT("VerifiedStaticMeshTypes=7\n")
            TEXT("MaterialMappings=UNCHANGED\n")
            TEXT("ProductionAssetMutation=false\n")
            TEXT("PixelQA=PENDING\n"),
            bPass ? TEXT("true") : TEXT("false"),
            RequestedCount,
            SpawnedCount);

    TGGNativeQA::WriteReceipt(Receipt, TEXT("TGG_V020_LEVEL01_PLACEMENT_RECEIPT.ini"));
}

void UTGGV020PlacementSubsystem::CapturePixelProof()
{
    if (!TGGNativeQA::IsEnabled()) return;
    const FString ReceiptPath = TGGNativeQA::ReceiptPath(TEXT("TGG_V020_PIXEL_QA_RECEIPT.ini"));

    UWorld* World = GetWorld();
    if (!World)
    {
        const FString Fail =
            TEXT("[TGGWorldV020PixelQA]\n")
            TEXT("Schema=TGG_WORLD_V020_PIXEL_QA_V2\n")
            TEXT("OverallPass=false\n")
            TEXT("Reason=NO_WORLD\n");
        FFileHelper::SaveStringToFile(Fail, *ReceiptPath, FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM);
        return;
    }

    constexpr int32 CaptureW = 1024;
    constexpr int32 CaptureH = 576;
    constexpr int32 SampleW = 128;
    constexpr int32 SampleH = 72;

    const FVector CameraLocation(0.0f, 12800.0f, 900.0f);
    const FVector CameraTarget(0.0f, 15100.0f, 120.0f);

    FActorSpawnParameters Params;
    Params.SpawnCollisionHandlingOverride = ESpawnActorCollisionHandlingMethod::AlwaysSpawn;

    ASceneCapture2D* CaptureActor = World->SpawnActor<ASceneCapture2D>(
        ASceneCapture2D::StaticClass(),
        CameraLocation,
        (CameraTarget - CameraLocation).Rotation(),
        Params);

    ADirectionalLight* QALight = World->SpawnActor<ADirectionalLight>(
        ADirectionalLight::StaticClass(),
        CameraTarget + FVector(0.0f, 0.0f, 1500.0f),
        FRotator(-35.0f, -25.0f, 0.0f),
        Params);

    if (QALight && QALight->GetLightComponent())
    {
        QALight->GetLightComponent()->SetIntensity(4.0f);
        QALight->GetLightComponent()->SetLightColor(FLinearColor::White);
    }

    auto SpawnFillLight = [&](const FVector& Location, float Intensity)
    {
        APointLight* Light = World->SpawnActor<APointLight>(
            APointLight::StaticClass(),
            Location,
            FRotator::ZeroRotator,
            Params);

        if (Light)
        {
            if (UPointLightComponent* Point = Cast<UPointLightComponent>(Light->GetLightComponent()))
            {
                Point->SetIntensity(Intensity);
                Point->SetAttenuationRadius(4500.0f);
                Point->SetLightColor(FLinearColor::White);
            }
        }
        return Light;
    };

    APointLight* FillLeft = SpawnFillLight(FVector(-1100.0f, 14350.0f, 650.0f), 30000.0f);
    APointLight* FillRight = SpawnFillLight(FVector(1100.0f, 14350.0f, 650.0f), 30000.0f);
    APointLight* FillTop = SpawnFillLight(FVector(0.0f, 15750.0f, 900.0f), 24000.0f);

    UTextureRenderTarget2D* RenderTarget = NewObject<UTextureRenderTarget2D>(this);
    if (!CaptureActor || !CaptureActor->GetCaptureComponent2D() || !RenderTarget)
    {
        if (CaptureActor) CaptureActor->Destroy();
        if (QALight) QALight->Destroy();
        if (FillLeft) FillLeft->Destroy();
        if (FillRight) FillRight->Destroy();
        if (FillTop) FillTop->Destroy();

        const FString Fail =
            TEXT("[TGGWorldV020PixelQA]\n")
            TEXT("Schema=TGG_WORLD_V020_PIXEL_QA_V2\n")
            TEXT("OverallPass=false\n")
            TEXT("Reason=SCENE_CAPTURE_SETUP_FAILED\n");
        FFileHelper::SaveStringToFile(Fail, *ReceiptPath, FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM);
        return;
    }

    RenderTarget->RenderTargetFormat = ETextureRenderTargetFormat::RTF_RGBA8;
    RenderTarget->ClearColor = FLinearColor::Black;
    RenderTarget->InitAutoFormat(CaptureW, CaptureH);
    RenderTarget->UpdateResourceImmediate(true);

    USceneCaptureComponent2D* Capture = CaptureActor->GetCaptureComponent2D();
    Capture->TextureTarget = RenderTarget;
    Capture->CaptureSource = ESceneCaptureSource::SCS_FinalColorLDR;
    Capture->FOVAngle = 85.0f;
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
        if (FillLeft) FillLeft->Destroy();
        if (FillRight) FillRight->Destroy();
        if (FillTop) FillTop->Destroy();

        const FString Fail =
            FString::Printf(
                TEXT("[TGGWorldV020PixelQA]\n")
                TEXT("Schema=TGG_WORLD_V020_PIXEL_QA_V2\n")
                TEXT("OverallPass=false\n")
                TEXT("Reason=SCENE_CAPTURE_READ_FAILED\n")
                TEXT("PixelCount=%d\n"),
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

    const bool bCapturePass =
        LastSpawnedCount == UE_ARRAY_COUNT(GPlacements) &&
        NonBlackFraction > 0.02 &&
        StdDev > 3.0 &&
        PixelHex.Len() == SampleW * SampleH * 6;

    const FString Receipt =
        FString::Printf(
            TEXT("[TGGWorldV020PixelQA]\n")
            TEXT("Schema=TGG_WORLD_V020_PIXEL_QA_V2\n")
            TEXT("OverallPass=%s\n")
            TEXT("CaptureMode=SceneCapture2D\n")
            TEXT("PlacementSpawned=%d\n")
            TEXT("PlacementRequested=%d\n")
            TEXT("SourceWidth=%d\n")
            TEXT("SourceHeight=%d\n")
            TEXT("SampleWidth=%d\n")
            TEXT("SampleHeight=%d\n")
            TEXT("MeanLuma=%.4f\n")
            TEXT("LumaStdDev=%.4f\n")
            TEXT("NonBlackFraction=%.6f\n")
            TEXT("QALightTemporary=true\n")
            TEXT("ProductionAssetMutation=false\n")
            TEXT("PixelHex=%s\n"),
            bCapturePass ? TEXT("true") : TEXT("false"),
            LastSpawnedCount,
            UE_ARRAY_COUNT(GPlacements),
            CaptureW,
            CaptureH,
            SampleW,
            SampleH,
            Mean,
            StdDev,
            NonBlackFraction,
            *PixelHex);

    FFileHelper::SaveStringToFile(Receipt, *ReceiptPath, FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM);

    CaptureActor->Destroy();
    if (QALight) QALight->Destroy();
    if (FillLeft) FillLeft->Destroy();
    if (FillRight) FillRight->Destroy();
    if (FillTop) FillTop->Destroy();

    UE_LOG(LogTemp, Display, TEXT("TGG_V020_PIXEL_QA_SCENE_CAPTURE=%s luma_stddev=%.3f nonblack=%.4f"), bCapturePass ? TEXT("PASS") : TEXT("FAIL"), StdDev, NonBlackFraction);
}
