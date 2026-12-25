#include "TGGRebootCharacter.h"
#include "UObject/Package.h"
#include "TGGNativeQAPolicy.h"
#include "TGGHouseDoorQA.h"
#include "TGGHouseMediaQA.h"

#include "Camera/CameraComponent.h"
#include "Components/CapsuleComponent.h"
#include "Components/InputComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Components/SkeletalMeshComponent.h"
#include "Engine/SkeletalMesh.h"
#include "Animation/AnimSequence.h"
#include "Animation/SkeletalMeshActor.h"
#include "Camera/CameraActor.h"
#include "Animation/AnimSingleNodeInstance.h"
#include "GameFramework/CharacterMovementComponent.h"
#include "GameFramework/Controller.h"
#include "GameFramework/SpringArmComponent.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Materials/MaterialInterface.h"
#include "UObject/ConstructorHelpers.h"
#include "GameFramework/PlayerController.h"
#include "InputCoreTypes.h"
#include "Kismet/KismetSystemLibrary.h"
#include "Kismet/GameplayStatics.h"
#include "Engine/Engine.h"
#include "Engine/GameViewportClient.h"
#include "UnrealClient.h"
#include "Misc/CommandLine.h"
#include "Misc/Parse.h"
#include "Misc/Paths.h"
#include "Misc/FileHelper.h"
#include "HAL/FileManager.h"
#include "HAL/PlatformMisc.h"
#include "Engine/World.h"
#include "EngineUtils.h"
#include "Engine/PointLight.h"
#include "Components/PointLightComponent.h"
#include "Widgets/SOverlay.h"
#include "Widgets/Layout/SBorder.h"
#include "Widgets/Layout/SBox.h"
#include "Widgets/Text/STextBlock.h"
#include "Styling/CoreStyle.h"

namespace
{
bool SpawnNativeMpfbCandidate(UWorld* World, const TCHAR* Candidate, const FString& Folder, const TCHAR* Animation, const TArray<FString>& Suffixes, const FVector& Position, float Offset, float Yaw=180.f, bool bFreeze=false)
{
    TArray<USkeletalMesh*> Parts;
    FBox Combined(ForceInit);
    UAnimSequence* Walk=LoadObject<UAnimSequence>(nullptr,*(Folder+Animation+TEXT(".")+Animation));
    if(!Walk||Walk->GetPlayLength()<0.5f)return false;
    for(const FString& Suffix:Suffixes)
    {
        const FString Name=FString(Candidate)+TEXT("_Review_Body_")+Suffix;
        USkeletalMesh* Part=LoadObject<USkeletalMesh>(nullptr,*(Folder+Name+TEXT(".")+Name));
        if(!Part||Part->GetSkeleton()!=Walk->GetSkeleton())return false;
        Parts.Add(Part);const FBoxSphereBounds B=Part->GetBounds();
        Combined+=FBox(B.Origin-B.BoxExtent,B.Origin+B.BoxExtent);
    }
    const float Height=Combined.Max.Z-Combined.Min.Z;
    const float Scale=Height>=1.4f&&Height<=2.1f?100.f:1.f;
    if(!Combined.IsValid||Height*Scale<140.f||Height*Scale>210.f||FMath::Abs(Combined.Min.Z*Scale)>30.f||Parts.Num()!=7)return false;
    for(USkeletalMesh* Part:Parts)
    {
        ASkeletalMeshActor* Actor=World->SpawnActor<ASkeletalMeshActor>(Position-FVector(0,0,Combined.Min.Z*Scale),FRotator(0,Yaw,0));
        if(!Actor)return false;
        auto* C=Actor->GetSkeletalMeshComponent();
        C->SetSkeletalMeshAsset(Part);C->SetCollisionEnabled(ECollisionEnabled::NoCollision);C->SetRelativeScale3D(FVector(Scale));
        C->SetVisibility(true,true);C->SetHiddenInGame(false,true);
        C->VisibilityBasedAnimTickOption=EVisibilityBasedAnimTickOption::AlwaysTickPoseAndRefreshBones;C->PlayAnimation(Walk,true);
        if(auto* A=C->GetSingleNodeInstance()){A->SetPosition(Offset,false);if(bFreeze)A->SetPlaying(false);}
    }
    UE_LOG(LogTemp,Display,TEXT("TGG_MPFB_CAST_QA: %s parts=%d height=%.2f walk=%.3f phase=%.2f"),Candidate,Parts.Num(),Height*Scale,Walk->GetPlayLength(),Offset);
    return true;
}

bool SpawnMpfbHairTier(UWorld* World,const FString& Name,bool bHigh,const FVector& Position,float Phase,float Yaw,bool bFreeze)
{
    if(Name==TEXT("Jordan"))
    {
        const FString Folder=bHigh?TEXT("/Game/TGGWorld/IsolatedImport/JordanHairHigh_4f8fcf0961f24da7adcd0139e858fc19/Jordan-hair-review/SkeletalMeshes/"):TEXT("/Game/TGGWorld/IsolatedImport/JordanHairLow_cb869a1c36b74c01a6de31d59dfa22e3/Jordan-hair-low/SkeletalMeshes/");
        const TCHAR* Anim=bHigh?TEXT("Jordan-hair-review_Anim"):TEXT("Jordan-hair-low_Anim");
        return SpawnNativeMpfbCandidate(World,TEXT("Jordan"),Folder,Anim,{TEXT("Game"),TEXT("short04_Game"),TEXT("eyebrow001_Game"),TEXT("eyelashes01_Game"),TEXT("male_casualsuit01_Game"),TEXT("high-poly_Game"),TEXT("shoes05_Game")},Position,Phase,Yaw,bFreeze);
    }
    if(Name==TEXT("Ray"))
    {
        const FString Folder=bHigh?TEXT("/Game/TGGWorld/IsolatedImport/RayHairHigh_280a41db31704648b326ffc435e48bb2/Ray-hair-review/SkeletalMeshes/"):TEXT("/Game/TGGWorld/IsolatedImport/RayHairLow_e69c34e084d74bbbaa196a66f3198c50/Ray-hair-low/SkeletalMeshes/");
        const TCHAR* Anim=bHigh?TEXT("Ray-hair-review_Anim"):TEXT("Ray-hair-low_Anim");
        return SpawnNativeMpfbCandidate(World,TEXT("Ray"),Folder,Anim,{TEXT("Game"),TEXT("short01_Game"),TEXT("eyebrow001_Game"),TEXT("eyelashes01_Game"),TEXT("male_casualsuit05_Game"),TEXT("high-poly_Game"),TEXT("shoes03_Game")},Position,Phase,Yaw,bFreeze);
    }
    if(Name==TEXT("Denise"))
    {
        const FString Folder=bHigh?TEXT("/Game/TGGWorld/IsolatedImport/DeniseHairHigh_76eb09ffea4943e58234fceac1ffbdf8/Denise-hair-review/SkeletalMeshes/"):TEXT("/Game/TGGWorld/IsolatedImport/DeniseHairLow_34cf89ee98c74fcab440699e8fa29612/Denise-hair-low/SkeletalMeshes/");
        const TCHAR* Anim=bHigh?TEXT("Denise-hair-review_Anim"):TEXT("Denise-hair-low_Anim");
        return SpawnNativeMpfbCandidate(World,TEXT("Denise"),Folder,Anim,{TEXT("Game"),TEXT("bob02_Game"),TEXT("eyebrow001_Game"),TEXT("eyelashes01_Game"),TEXT("female_elegantsuit01_Game"),TEXT("high-poly_Game"),TEXT("shoes04_Game")},Position,Phase,Yaw,bFreeze);
    }
    if(Name==TEXT("Nia"))
    {
        const FString Folder=bHigh?TEXT("/Game/TGGWorld/IsolatedImport/NiaHairHigh_54e406a597eb4a5fba9b7b20acd78a3f/Nia-coil-high/SkeletalMeshes/"):TEXT("/Game/TGGWorld/IsolatedImport/NiaHairLow_ef43212847ec4afeae9c6a1eb9e6af39/Nia-hair-low/SkeletalMeshes/");
        const TCHAR* Anim=bHigh?TEXT("Nia-coil-high_Anim"):TEXT("Nia-hair-low_Anim");
        return SpawnNativeMpfbCandidate(World,TEXT("Nia"),Folder,Anim,{TEXT("Game"),TEXT("coil_updo_Game"),TEXT("eyebrow001_Game"),TEXT("eyelashes01_Game"),TEXT("female_sportsuit01_Game"),TEXT("high-poly_Game"),TEXT("shoes05_Game")},Position,Phase,Yaw,bFreeze);
    }
    return false;
}

bool SpawnDenisePrototype(UWorld* World, const FVector& Position)
{
    const bool bMotion=FParse::Param(FCommandLine::Get(),TEXT("TGGDeniseMotionQA"));
    const FString Folder=bMotion
        ? TEXT("/Game/TGGWorld/IsolatedImport/DeniseReview_0284bed90b9e4eb88172de12d12f3a3c/Denise-walk-review/SkeletalMeshes/")
        : TEXT("/Game/TGGWorld/IsolatedImport/DeniseReview_3d9cc626d6844feaaf1b0ee4f7b93a0d/Denise-review/SkeletalMeshes/");
    UAnimSequence* Walk=bMotion?LoadObject<UAnimSequence>(nullptr,*(Folder+TEXT("Denise-walk-review_Anim.Denise-walk-review_Anim"))):nullptr;
    if(bMotion&&!Walk)return false;
    TArray<USkeletalMesh*> Parts;
    FBox Combined(ForceInit);
    for (const TCHAR* Suffix : {TEXT("Game"),TEXT("bob01_Game"),TEXT("eyebrow001_Game"),TEXT("eyelashes01_Game"),TEXT("female_casualsuit01_Game"),TEXT("high-poly_Game"),TEXT("shoes01_Game")})
    {
        const FString Name=FString(TEXT("Denise_Review_Body_"))+Suffix;
        USkeletalMesh* Part=LoadObject<USkeletalMesh>(nullptr,*(Folder+Name+TEXT(".")+Name));
        if (!Part || !Part->GetSkeleton()) return false;
        Parts.Add(Part);
        const FBoxSphereBounds B=Part->GetBounds();
        Combined+=FBox(B.Origin-B.BoxExtent,B.Origin+B.BoxExtent);
    }
    const float Height=Combined.Max.Z-Combined.Min.Z;
    const float Scale=Height>=1.4f&&Height<=2.1f ? 100.f : 1.f;
    if (!Combined.IsValid||Height*Scale<140.f||Height*Scale>210.f||FMath::Abs(Combined.Min.Z*Scale)>30.f) return false;
    for (USkeletalMesh* Part : Parts)
    {
        if (Part->GetSkeleton()!=Parts[0]->GetSkeleton()) return false;
        ASkeletalMeshActor* Actor=World->SpawnActor<ASkeletalMeshActor>(Position-FVector(0,0,Combined.Min.Z*Scale),FRotator(0,180,0));
        if(!Actor) return false;
        auto* C=Actor->GetSkeletalMeshComponent();
        C->SetSkeletalMeshAsset(Part); C->SetCollisionEnabled(ECollisionEnabled::NoCollision);
        C->SetRelativeScale3D(FVector(Scale)); C->SetOwnerNoSee(false); C->SetOnlyOwnerSee(false);
        C->SetVisibility(true,true); C->SetHiddenInGame(false,true);
        if(Walk){if(Walk->GetSkeleton()!=Part->GetSkeleton())return false;C->VisibilityBasedAnimTickOption=EVisibilityBasedAnimTickOption::AlwaysTickPoseAndRefreshBones;C->PlayAnimation(Walk,true);}
    }
    UE_LOG(LogTemp,Display,TEXT("TGG_DENISE_QA: meshes=%d height=%.2f scale=%.2f walk_length=%.3f"),Parts.Num(),Height*Scale,Scale,Walk?Walk->GetPlayLength():0.f);
    return true;
}

bool SpawnNativeCastCandidate(UWorld* World, const TCHAR* Candidate, const TCHAR* PartPrefix, const FVector& Position)
{
    const FString Folder = FString::Printf(TEXT("/Game/TGGWorld/IsolatedImport/CastReview_fb71d4372dc24923a4b32bcbd50b3168/%s/%s/SkeletalMeshes/"), Candidate, Candidate);
    TArray<USkeletalMesh*> Parts;
    FBox Combined(ForceInit);
    for (const TCHAR* Suffix : {TEXT("Body"), TEXT("Feet"), TEXT("Head"), TEXT("Legs")})
    {
        const FString Name = FString::Printf(TEXT("%s_%s"), PartPrefix, Suffix);
        const FString Path = Folder + Name + TEXT(".") + Name;
        USkeletalMesh* Part = LoadObject<USkeletalMesh>(nullptr, *Path);
        if (!Part) { UE_LOG(LogTemp,Error,TEXT("TGG_CAST_QA: missing mesh %s"),*Path); return false; }
        Parts.Add(Part);
        const FBoxSphereBounds B = Part->GetBounds();
        Combined += FBox(B.Origin-B.BoxExtent, B.Origin+B.BoxExtent);
    }
    const FString CandidateName(Candidate);
    const FString IdleName = CandidateName==TEXT("denise-household-polished") ? TEXT("denise-ho_lishedIdle") :
        CandidateName==TEXT("city-suit-candidate-polished") ? TEXT("city-s_hedIdle") :
        CandidateName==TEXT("ray-household-polished") ? TEXT("ray-househol_-polishedIdle") :
        CandidateName==TEXT("nia-household-polished") ? TEXT("nia-househol_-polishedIdle") : TEXT("");
    UAnimSequence* Idle = LoadObject<UAnimSequence>(nullptr, *(Folder+IdleName+TEXT(".")+IdleName));
    if (!Idle || !Combined.IsValid) { UE_LOG(LogTemp,Error,TEXT("TGG_CAST_QA: %s missing idle or invalid bounds"),Candidate); return false; }
    const float RawHeight = Combined.Max.Z-Combined.Min.Z;
    const float Scale = RawHeight>=1.4f && RawHeight<=2.1f ? 100.0f : 1.0f;
    const float Height = RawHeight*Scale;
    UE_LOG(LogTemp,Display,TEXT("TGG_CAST_QA: %s rawHeight=%.3f min=%s max=%s scale=%.2f"),Candidate,RawHeight,*Combined.Min.ToString(),*Combined.Max.ToString(),Scale);
    if (Height<140.f || Height>210.f || FMath::Abs(Combined.Min.Z*Scale)>30.f) return false;
    for (USkeletalMesh* Part : Parts)
    {
        if (Part->GetSkeleton()!=Idle->GetSkeleton()) { UE_LOG(LogTemp,Error,TEXT("TGG_CAST_QA: %s skeleton mismatch on %s"),Candidate,*Part->GetName()); return false; }
        ASkeletalMeshActor* Actor = World->SpawnActor<ASkeletalMeshActor>(Position-FVector(0,0,Combined.Min.Z*Scale), FRotator(0,180,0));
        if (!Actor) return false;
        USkeletalMeshComponent* Component = Actor->GetSkeletalMeshComponent();
        Component->SetSkeletalMeshAsset(Part);
        Component->SetCollisionEnabled(ECollisionEnabled::NoCollision);
        Component->SetRelativeScale3D(FVector(Scale));
        Component->SetOwnerNoSee(false);
        Component->SetOnlyOwnerSee(false);
        Component->SetVisibility(true,true);
        Component->SetHiddenInGame(false,true);
        Component->VisibilityBasedAnimTickOption=EVisibilityBasedAnimTickOption::AlwaysTickPoseAndRefreshBones;
        Component->PlayAnimation(Idle,true);
    }
    UE_LOG(LogTemp,Display,TEXT("TGG_CAST_QA: %s height=%.2f scale=%.2f parts=%d idle=%.3f"),Candidate,Height,Scale,Parts.Num(),Idle->GetPlayLength());
    return true;
}
}

ATGGRebootCharacter::ATGGRebootCharacter()
{
    PrimaryActorTick.bCanEverTick = true;

    bUseControllerRotationPitch = false;
    bUseControllerRotationYaw = false;
    bUseControllerRotationRoll = false;

    GetCharacterMovement()->bOrientRotationToMovement = true;
    GetCharacterMovement()->RotationRate = FRotator(0.0f, 540.0f, 0.0f);
    GetCharacterMovement()->MaxWalkSpeed = 620.0f;
    GetCharacterMovement()->JumpZVelocity = 650.0f;
    GetCharacterMovement()->AirControl = 0.38f;

    CameraBoom = CreateDefaultSubobject<USpringArmComponent>(TEXT("CameraBoom"));
    CameraBoom->SetupAttachment(RootComponent);
    CameraBoom->TargetArmLength = 780.0f;
    CameraBoom->SetRelativeLocation(FVector(0.0f, 0.0f, 120.0f));
    CameraBoom->SocketOffset = FVector(0.0f, 55.0f, 70.0f);
    CameraBoom->bUsePawnControlRotation = true;
    CameraBoom->bDoCollisionTest = true;
    CameraBoom->ProbeSize = 18.0f;
    CameraBoom->ProbeChannel = ECC_Camera;
    CameraBoom->CameraLagSpeed = 10.0f;
    CameraBoom->bEnableCameraLag = true;

    FollowCamera = CreateDefaultSubobject<UCameraComponent>(TEXT("FollowCamera"));
    FollowCamera->SetupAttachment(CameraBoom, USpringArmComponent::SocketName);
    FollowCamera->bUsePawnControlRotation = false;
    FollowCamera->FieldOfView = 84.0f;

    BodyVisual = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("BodyVisual"));
    BodyVisual->SetupAttachment(GetCapsuleComponent());
    BodyVisual->SetCollisionEnabled(ECollisionEnabled::NoCollision);
    BodyVisual->SetRelativeLocation(FVector(0.0f, 0.0f, 0.0f));
    BodyVisual->SetRelativeScale3D(FVector(0.34f, 0.30f, 0.68f));

    HeadVisual = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("HeadVisual"));
    HeadVisual->SetupAttachment(GetCapsuleComponent());
    HeadVisual->SetCollisionEnabled(ECollisionEnabled::NoCollision);
    HeadVisual->SetRelativeLocation(FVector(0.0f, 0.0f, 63.0f));
    HeadVisual->SetRelativeScale3D(FVector(0.27f));

    LeftArmVisual = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("LeftArmVisual"));
    LeftArmVisual->SetupAttachment(GetCapsuleComponent());
    LeftArmVisual->SetCollisionEnabled(ECollisionEnabled::NoCollision);
    LeftArmVisual->SetRelativeLocation(FVector(0.0f, -34.0f, 2.0f));
    LeftArmVisual->SetRelativeScale3D(FVector(0.12f, 0.12f, 0.55f));

    RightArmVisual = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("RightArmVisual"));
    RightArmVisual->SetupAttachment(GetCapsuleComponent());
    RightArmVisual->SetCollisionEnabled(ECollisionEnabled::NoCollision);
    RightArmVisual->SetRelativeLocation(FVector(0.0f, 34.0f, 2.0f));
    RightArmVisual->SetRelativeScale3D(FVector(0.12f, 0.12f, 0.55f));

    LeftLegVisual = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("LeftLegVisual"));
    LeftLegVisual->SetupAttachment(GetCapsuleComponent());
    LeftLegVisual->SetCollisionEnabled(ECollisionEnabled::NoCollision);
    LeftLegVisual->SetRelativeLocation(FVector(0.0f, -15.0f, -55.0f));
    LeftLegVisual->SetRelativeScale3D(FVector(0.14f, 0.14f, 0.55f));

    RightLegVisual = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("RightLegVisual"));
    RightLegVisual->SetupAttachment(GetCapsuleComponent());
    RightLegVisual->SetCollisionEnabled(ECollisionEnabled::NoCollision);
    RightLegVisual->SetRelativeLocation(FVector(0.0f, 15.0f, -55.0f));
    RightLegVisual->SetRelativeScale3D(FVector(0.14f, 0.14f, 0.55f));

    HoodieShell = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("HoodieShell"));
    HoodieShell->SetupAttachment(GetCapsuleComponent());
    HoodieShell->SetCollisionEnabled(ECollisionEnabled::NoCollision);
    HoodieShell->SetRelativeLocation(FVector(0.0f, 0.0f, 8.0f));
    HoodieShell->SetRelativeScale3D(FVector(0.40f, 0.36f, 0.58f));

    WaistBand = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("WaistBand"));
    WaistBand->SetupAttachment(GetCapsuleComponent());
    WaistBand->SetCollisionEnabled(ECollisionEnabled::NoCollision);
    WaistBand->SetRelativeLocation(FVector(0.0f, 0.0f, -30.0f));
    WaistBand->SetRelativeScale3D(FVector(0.32f, 0.34f, 0.07f));

    ChainAccent = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("ChainAccent"));
    ChainAccent->SetupAttachment(GetCapsuleComponent());
    ChainAccent->SetCollisionEnabled(ECollisionEnabled::NoCollision);
    ChainAccent->SetRelativeLocation(FVector(21.0f, 0.0f, 29.0f));
    ChainAccent->SetRelativeScale3D(FVector(0.035f, 0.22f, 0.18f));

    ShoulderLayer = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("ShoulderLayer"));
    ShoulderLayer->SetupAttachment(GetCapsuleComponent());
    ShoulderLayer->SetCollisionEnabled(ECollisionEnabled::NoCollision);
    ShoulderLayer->SetRelativeLocation(FVector(0.0f, 0.0f, 27.0f));
    ShoulderLayer->SetRelativeScale3D(FVector(0.39f, 0.43f, 0.10f));

    static ConstructorHelpers::FObjectFinder<UStaticMesh> CylinderMesh(TEXT("/Engine/BasicShapes/Cylinder.Cylinder"));
    if (CylinderMesh.Succeeded())
    {
        BodyVisual->SetStaticMesh(CylinderMesh.Object);
        LeftArmVisual->SetStaticMesh(CylinderMesh.Object);
        RightArmVisual->SetStaticMesh(CylinderMesh.Object);
        LeftLegVisual->SetStaticMesh(CylinderMesh.Object);
        RightLegVisual->SetStaticMesh(CylinderMesh.Object);
        HoodieShell->SetStaticMesh(CylinderMesh.Object);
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
        ChainAccent->SetStaticMesh(CubeMesh.Object);
        ShoulderLayer->SetStaticMesh(CubeMesh.Object);
    }
}

void ATGGRebootCharacter::BeginPlay()
{
    Super::BeginPlay();

    // Only the disposable house walkthrough: keep the camera inside small rooms,
    // below the measured ceiling, rather than using the legacy 7.8 m city chase arm.
    if (TGGNativeQA::IsHouseWalkEnabled())
    {
        CameraBoom->TargetArmLength = 225.0f;
        CameraBoom->SetRelativeLocation(FVector(0.0f, 0.0f, 55.0f));
        CameraBoom->SocketOffset = FVector(0.0f, 24.0f, 22.0f);
        CameraBoom->ProbeSize = 12.0f;
        CameraBoom->CameraLagSpeed = 18.0f;
        CameraBoom->CameraLagMaxDistance = 60.0f;
    }

    // Opt-in only: never actuate input or write test data during ordinary gameplay.
    bTGGMovementQAEnabled = TGGNativeQA::IsEnabled() && FParse::Param(FCommandLine::Get(), TEXT("TGGMovementQA"));
    if (bTGGMovementQAEnabled)
    {
        UE_LOG(LogTemp, Display, TEXT("TGG_MOVEMENT_QA: ARMED (SIMULATED, NOT PHYSICAL KEYBOARD)"));
    }
    bTGGHouseRenderedQA = bTGGMovementQAEnabled && TGGNativeQA::IsHouseWalkEnabled()
        && FParse::Param(FCommandLine::Get(), TEXT("TGGRenderedWalkQA"));
    if (bTGGHouseRenderedQA)
    {
        TGGHouseStartShot = TGGNativeQA::ReceiptPath(TEXT("bedroom-render.png"));
        TGGHouseEndShot = TGGNativeQA::ReceiptPath(TEXT("hallway-render.png"));
    }

    // Explicit, disposable human appearance review only. No career identity or collision changes.
    const bool bHumanReview = TGGNativeQA::IsHouseWalkEnabled() && bTGGHouseRenderedQA
        && FParse::Param(FCommandLine::Get(), TEXT("TGGHumanAvatarQA"))
        && GetWorld() && TGGNativeQA::IsHouseWalkMap(GetWorld()->GetOutermost()->GetName());
    if (bHumanReview)
    {
        USkeletalMesh* Human = LoadObject<USkeletalMesh>(nullptr, TEXT("/Game/TGGWorld/IsolatedImport/AvatarReview_ea3f3c9a68e14f14b2339fe214fbb2fa/casual-man-normalized/SkeletalMeshes/casual-man-normalized.casual-man-normalized"));
        UAnimSequence* Walk = LoadObject<UAnimSequence>(nullptr, TEXT("/Game/TGGWorld/IsolatedImport/AvatarReview_ea3f3c9a68e14f14b2339fe214fbb2fa/casual-man-normalized/SkeletalMeshes/casual-man-normalizedwalk.casual-man-normalizedwalk"));
        if (!Human || !Walk || Human->GetSkeleton() != Walk->GetSkeleton())
        {
            UE_LOG(LogTemp, Error, TEXT("TGG_HUMAN_QA: missing compatible skeletal assets"));
            FPlatformMisc::RequestExit(false);
            return;
        }
        const FBoxSphereBounds Bounds = Human->GetBounds();
        const float RawHeight = 2.0f * Bounds.BoxExtent.Z;
        // The hash-pinned GLB is authored in meters. UE 5.8 imported measured height as 1.80 units.
        // Accept only measured human-size meters or centimeters; do not infer arbitrary scale.
        const float VisualScale = RawHeight >= 1.4f && RawHeight <= 2.1f ? 100.0f : 1.0f;
        const float Height = RawHeight * VisualScale;
        const float Bottom = (Bounds.Origin.Z - Bounds.BoxExtent.Z) * VisualScale;
        if (Height < 140.0f || Height > 210.0f || FMath::Abs(Bottom) > 220.0f)
        {
            UE_LOG(LogTemp, Error, TEXT("TGG_HUMAN_QA: unexpected bounds height=%.2f bottom=%.2f"), Height, Bottom);
            FPlatformMisc::RequestExit(false);
            return;
        }
        USkeletalMeshComponent* HumanMesh = GetMesh();
        HumanMesh->SetSkeletalMeshAsset(Human);
        HumanMesh->SetRelativeScale3D(FVector(VisualScale));
        HumanMesh->SetCollisionEnabled(ECollisionEnabled::NoCollision);
        HumanMesh->SetRelativeLocation(FVector(0.0f, 0.0f, -GetCapsuleComponent()->GetUnscaledCapsuleHalfHeight() - Bottom));
        // The authored GLB faces +Y after import; align its face with character movement (+X).
        HumanMesh->SetRelativeRotation(FRotator(0.0f, -90.0f, 0.0f));
        FollowCamera->SetRelativeRotation(FRotator(-10.0f, 0.0f, 0.0f));
        HumanMesh->SetVisibility(true, true);
        HumanMesh->SetHiddenInGame(false, true);
        HumanMesh->SetOwnerNoSee(false);
        HumanMesh->SetOnlyOwnerSee(false);
        HumanMesh->SetRenderInMainPass(true);
        HumanMesh->SetCastShadow(true);
        HumanMesh->bUseAttachParentBound = false;
        HumanMesh->bComponentUseFixedSkelBounds = true;
        HumanMesh->VisibilityBasedAnimTickOption = EVisibilityBasedAnimTickOption::AlwaysTickPoseAndRefreshBones;
        HumanMesh->UpdateBounds();
        HumanMesh->MarkRenderStateDirty();
        HumanMesh->PlayAnimation(Walk, true);
        if (UAnimSingleNodeInstance* Anim = HumanMesh->GetSingleNodeInstance())
        {
            Anim->SetPosition(0.0f, false);
            Anim->SetPlaying(false);
        }
        else
        {
            UE_LOG(LogTemp, Error, TEXT("TGG_HUMAN_QA: missing single-node animation instance"));
            FPlatformMisc::RequestExit(false);
            return;
        }
        for (UStaticMeshComponent* Primitive : {BodyVisual.Get(), HeadVisual.Get(), LeftArmVisual.Get(), RightArmVisual.Get(), LeftLegVisual.Get(), RightLegVisual.Get(), HoodieShell.Get(), WaistBand.Get(), ChainAccent.Get(), ShoulderLayer.Get()})
        {
            Primitive->SetVisibility(false, true);
            Primitive->SetHiddenInGame(true, true);
        }
        UE_LOG(LogTemp, Display, TEXT("TGG_HUMAN_QA: MESH_BOUND height=%.2f bottom=%.2f materials=%d bones=%d WALK_READY"), Height, Bottom, HumanMesh->GetNumMaterials(), HumanMesh->GetNumBones());
    }

    const bool bJordanKeyboard= TGGNativeQA::IsHouseWalkEnabled()&&!bTGGMovementQAEnabled&&FParse::Param(FCommandLine::Get(),TEXT("TGGJordanKeyboardQA"));
    const bool bJordanReview=TGGNativeQA::IsHouseWalkEnabled()&&(bTGGHouseRenderedQA||bJordanKeyboard)
        &&FParse::Param(FCommandLine::Get(),TEXT("TGGJordanAvatarQA"))
        &&!FParse::Param(FCommandLine::Get(),TEXT("TGGHumanAvatarQA"))
        &&GetWorld()&&TGGNativeQA::IsHouseWalkMap(GetWorld()->GetOutermost()->GetName());
    if(bJordanReview)
    {
        const bool bNewHair=FParse::Param(FCommandLine::Get(),TEXT("TGGJordanHairQA"));
        const bool bHairHigh=bNewHair&&FParse::Param(FCommandLine::Get(),TEXT("TGGHairHigh"));
        const FString Folder=bNewHair?(bHairHigh?TEXT("/Game/TGGWorld/IsolatedImport/JordanHairHigh_4f8fcf0961f24da7adcd0139e858fc19/Jordan-hair-review/SkeletalMeshes/"):TEXT("/Game/TGGWorld/IsolatedImport/JordanHairLow_cb869a1c36b74c01a6de31d59dfa22e3/Jordan-hair-low/SkeletalMeshes/")):TEXT("/Game/TGGWorld/IsolatedImport/JordanReview_61a9133c926642b785e1b757b2717f79/Jordan-walk-review/SkeletalMeshes/");
        const TCHAR* AnimName=bNewHair?(bHairHigh?TEXT("Jordan-hair-review_Anim"):TEXT("Jordan-hair-low_Anim")):TEXT("Jordan-walk-review_Anim");
        UAnimSequence* Walk=LoadObject<UAnimSequence>(nullptr,*(Folder+AnimName+TEXT(".")+AnimName));
        TArray<USkeletalMesh*> Parts;FBox Combined(ForceInit);
        for(const TCHAR* Suffix:{TEXT("Game"),TEXT("short04_Game"),TEXT("eyebrow001_Game"),TEXT("eyelashes01_Game"),TEXT("male_casualsuit01_Game"),TEXT("high-poly_Game"),TEXT("shoes05_Game")})
        {
            const FString Name=FString(TEXT("Jordan_Review_Body_"))+Suffix;
            USkeletalMesh* Part=LoadObject<USkeletalMesh>(nullptr,*(Folder+Name+TEXT(".")+Name));
            if(!Part||!Walk||Part->GetSkeleton()!=Walk->GetSkeleton()){UE_LOG(LogTemp,Error,TEXT("TGG_JORDAN_QA missing compatible part %s"),*Name);FPlatformMisc::RequestExit(false);return;}
            Parts.Add(Part);const FBoxSphereBounds Bounds=Part->GetBounds();Combined+=FBox(Bounds.Origin-Bounds.BoxExtent,Bounds.Origin+Bounds.BoxExtent);
        }
        const float RawHeight=Combined.Max.Z-Combined.Min.Z;
        const float Scale=RawHeight>=1.4f&&RawHeight<=2.1f?100.f:1.f;
        const float Bottom=Combined.Min.Z*Scale;
        if(!Combined.IsValid||RawHeight*Scale<140.f||RawHeight*Scale>210.f||FMath::Abs(Bottom)>30.f){UE_LOG(LogTemp,Error,TEXT("TGG_JORDAN_QA invalid height/bottom"));FPlatformMisc::RequestExit(false);return;}
        auto* Human=GetMesh();
        Human->SetSkeletalMeshAsset(Parts[0]);Human->SetRelativeScale3D(FVector(Scale));Human->SetCollisionEnabled(ECollisionEnabled::NoCollision);
        Human->SetRelativeLocation(FVector(0,0,-GetCapsuleComponent()->GetUnscaledCapsuleHalfHeight()-Bottom));
        Human->SetRelativeRotation(FRotator(0,-90,0));
        FollowCamera->SetRelativeRotation(FRotator(-10,0,0));
        Human->SetVisibility(true,true);Human->SetHiddenInGame(false,true);Human->SetOwnerNoSee(false);Human->SetOnlyOwnerSee(false);Human->SetRenderInMainPass(true);Human->SetCastShadow(true);
        Human->VisibilityBasedAnimTickOption=EVisibilityBasedAnimTickOption::AlwaysTickPoseAndRefreshBones;
        Human->bUseAttachParentBound=false;Human->bComponentUseFixedSkelBounds=true;Human->PlayAnimation(Walk,true);
        if(auto* A=Human->GetSingleNodeInstance()){A->SetPosition(0,false);A->SetPlaying(false);}else{FPlatformMisc::RequestExit(false);return;}
        for(int32 Index=1;Index<Parts.Num();++Index)
        {
            USkeletalMeshComponent* Child=NewObject<USkeletalMeshComponent>(this);
            if(!Child){FPlatformMisc::RequestExit(false);return;}
            AddInstanceComponent(Child);Child->SetupAttachment(Human);Child->SetSkeletalMeshAsset(Parts[Index]);Child->SetRelativeTransform(FTransform::Identity);
            Child->SetCollisionEnabled(ECollisionEnabled::NoCollision);Child->SetVisibility(true,true);Child->SetHiddenInGame(false,true);Child->SetOwnerNoSee(false);Child->SetOnlyOwnerSee(false);Child->SetRenderInMainPass(true);
            Child->SetLeaderPoseComponent(Human);Child->bUseAttachParentBound=false;Child->bComponentUseFixedSkelBounds=true;Child->RegisterComponent();
        }
        for(UStaticMeshComponent* Primitive:{BodyVisual.Get(),HeadVisual.Get(),LeftArmVisual.Get(),RightArmVisual.Get(),LeftLegVisual.Get(),RightLegVisual.Get(),HoodieShell.Get(),WaistBand.Get(),ChainAccent.Get(),ShoulderLayer.Get()})
        {Primitive->SetVisibility(false,true);Primitive->SetHiddenInGame(true,true);}
        UE_LOG(LogTemp,Display,TEXT("TGG_JORDAN_QA: height=%.2f bones=%d parts=%d capsule_half=%.2f"),RawHeight*Scale,Human->GetNumBones(),Parts.Num(),GetCapsuleComponent()->GetUnscaledCapsuleHalfHeight());
    }

    UMaterialInterface* BasicMaterial = LoadObject<UMaterialInterface>(
        nullptr, TEXT("/Engine/BasicShapes/BasicShapeMaterial.BasicShapeMaterial"));

    if (!BasicMaterial)
    {
        return;
    }

    UMaterialInstanceDynamic* CharcoalMaterial = UMaterialInstanceDynamic::Create(BasicMaterial, this);
    UMaterialInstanceDynamic* BlackMaterial = UMaterialInstanceDynamic::Create(BasicMaterial, this);
    UMaterialInstanceDynamic* GoldMaterial = UMaterialInstanceDynamic::Create(BasicMaterial, this);
    UMaterialInstanceDynamic* SkinMaterial = UMaterialInstanceDynamic::Create(BasicMaterial, this);
    UMaterialInstanceDynamic* AccentMaterial = UMaterialInstanceDynamic::Create(BasicMaterial, this);

    if (CharcoalMaterial)
    {
        CharcoalMaterial->SetVectorParameterValue(TEXT("Color"), FLinearColor(0.035f, 0.040f, 0.055f, 1.0f));
        HoodieShell->SetMaterial(0, CharcoalMaterial);
        ShoulderLayer->SetMaterial(0, CharcoalMaterial);
    }
    if (BlackMaterial)
    {
        BlackMaterial->SetVectorParameterValue(TEXT("Color"), FLinearColor(0.010f, 0.012f, 0.018f, 1.0f));
        BodyVisual->SetMaterial(0, BlackMaterial);
        LeftLegVisual->SetMaterial(0, BlackMaterial);
        RightLegVisual->SetMaterial(0, BlackMaterial);
        WaistBand->SetMaterial(0, BlackMaterial);
    }
    if (GoldMaterial)
    {
        GoldMaterial->SetVectorParameterValue(TEXT("Color"), FLinearColor(0.92f, 0.62f, 0.08f, 1.0f));
        ChainAccent->SetMaterial(0, GoldMaterial);
    }
    if (SkinMaterial)
    {
        SkinMaterial->SetVectorParameterValue(TEXT("Color"), FLinearColor(0.42f, 0.30f, 0.23f, 1.0f));
        HeadVisual->SetMaterial(0, SkinMaterial);
    }
    if (AccentMaterial)
    {
        AccentMaterial->SetVectorParameterValue(TEXT("Color"), FLinearColor(0.03f, 0.58f, 0.82f, 1.0f));
        LeftArmVisual->SetMaterial(0, AccentMaterial);
        RightArmVisual->SetMaterial(0, AccentMaterial);
    }
}

void ATGGRebootCharacter::SetupPlayerInputComponent(UInputComponent* PlayerInputComponent)
{
    Super::SetupPlayerInputComponent(PlayerInputComponent);
    if(ATGGHouseMediaQA::Enabled(GetWorld()))
    {
        PlayerInputComponent->BindKey(EKeys::F,IE_Pressed,this,&ATGGRebootCharacter::MediaPower).bConsumeInput=false;
        PlayerInputComponent->BindKey(EKeys::F2,IE_Pressed,this,&ATGGRebootCharacter::MediaFocus);
        PlayerInputComponent->BindKey(EKeys::LeftMouseButton,IE_Pressed,this,&ATGGRebootCharacter::MediaPointerDown);
        PlayerInputComponent->BindKey(EKeys::LeftMouseButton,IE_Released,this,&ATGGRebootCharacter::MediaPointerUp);
        const FKey TextKeys[]={EKeys::A,EKeys::B,EKeys::C,EKeys::D,EKeys::E,EKeys::F,EKeys::G,EKeys::H,EKeys::I,EKeys::J,EKeys::K,EKeys::L,EKeys::M,EKeys::N,EKeys::O,EKeys::P,EKeys::Q,EKeys::R,EKeys::S,EKeys::T,EKeys::U,EKeys::V,EKeys::W,EKeys::X,EKeys::Y,EKeys::Z,EKeys::Zero,EKeys::One,EKeys::Two,EKeys::Three,EKeys::Four,EKeys::Five,EKeys::Six,EKeys::Seven,EKeys::Eight,EKeys::Nine,EKeys::SpaceBar,EKeys::BackSpace,EKeys::Period,EKeys::Comma,EKeys::Hyphen};
        for(const FKey& K:TextKeys)PlayerInputComponent->BindKey(K,IE_Pressed,this,&ATGGRebootCharacter::MediaTextKey).bConsumeInput=false;

        PlayerInputComponent->BindKey(EKeys::PageUp,IE_Pressed,this,&ATGGRebootCharacter::MediaNext);
        PlayerInputComponent->BindKey(EKeys::PageDown,IE_Pressed,this,&ATGGRebootCharacter::MediaPrevious);
        PlayerInputComponent->BindKey(EKeys::Enter,IE_Pressed,this,&ATGGRebootCharacter::MediaAction);
        PlayerInputComponent->BindKey(EKeys::Gamepad_FaceButton_Top,IE_Pressed,this,&ATGGRebootCharacter::MediaPower);
        PlayerInputComponent->BindKey(EKeys::Gamepad_DPad_Right,IE_Pressed,this,&ATGGRebootCharacter::MediaNext);
        PlayerInputComponent->BindKey(EKeys::Gamepad_DPad_Left,IE_Pressed,this,&ATGGRebootCharacter::MediaPrevious);
    }

    if(TGGHouseDoorQA::Enabled(*this))
    {
        PlayerInputComponent->BindKey(EKeys::E, IE_Pressed, this, &ATGGRebootCharacter::InteractWithQADoor);
        PlayerInputComponent->BindKey(EKeys::Gamepad_FaceButton_Left, IE_Pressed, this, &ATGGRebootCharacter::InteractWithQADoor);
    }

    PlayerInputComponent->BindAxis(TEXT("MoveForward"), this, &ATGGRebootCharacter::MoveForward);
    PlayerInputComponent->BindAxis(TEXT("MoveRight"), this, &ATGGRebootCharacter::MoveRight);
    PlayerInputComponent->BindAxis(TEXT("Turn"), this, &ATGGRebootCharacter::Turn);
    PlayerInputComponent->BindAxis(TEXT("LookUp"), this, &ATGGRebootCharacter::LookUp);
    PlayerInputComponent->BindAction(TEXT("Jump"), IE_Pressed, this, &ATGGRebootCharacter::MediaGuardedJump);
    PlayerInputComponent->BindAction(TEXT("Jump"), IE_Released, this, &ACharacter::StopJumping);
    PlayerInputComponent->BindAction(TEXT("Sprint"), IE_Pressed, this, &ATGGRebootCharacter::SprintPressed);
    PlayerInputComponent->BindAction(TEXT("Sprint"), IE_Released, this, &ATGGRebootCharacter::SprintReleased);
    // Match original TGG WORLD controls: Escape pauses/resumes; F10 remains emergency exit.
    FInputKeyBinding& PauseBinding = PlayerInputComponent->BindKey(EKeys::Escape, IE_Pressed, this, &ATGGRebootCharacter::TogglePause);
    PauseBinding.bExecuteWhenPaused = true;
    FInputKeyBinding& QuitBinding = PlayerInputComponent->BindKey(EKeys::F10, IE_Pressed, this, &ATGGRebootCharacter::QuitToDesktop);
    QuitBinding.bExecuteWhenPaused = true;
}

void ATGGRebootCharacter::MoveForward(float Value)
{
    if(MediaFocusActive())return;
    if (!Controller || FMath::IsNearlyZero(Value))
    {
        return;
    }

    const FRotator ControlRotation = Controller->GetControlRotation();
    const FRotator YawRotation(0.0f, ControlRotation.Yaw, 0.0f);
    AddMovementInput(FRotationMatrix(YawRotation).GetUnitAxis(EAxis::X), Value);
}

void ATGGRebootCharacter::MoveRight(float Value)
{
    if(MediaFocusActive())return;
    if (!Controller || FMath::IsNearlyZero(Value))
    {
        return;
    }

    const FRotator ControlRotation = Controller->GetControlRotation();
    const FRotator YawRotation(0.0f, ControlRotation.Yaw, 0.0f);
    AddMovementInput(FRotationMatrix(YawRotation).GetUnitAxis(EAxis::Y), Value);
}

void ATGGRebootCharacter::Turn(float Value)
{
    if(MediaFocusActive())return;
    AddControllerYawInput(Value * 0.78f);
}

void ATGGRebootCharacter::LookUp(float Value)
{
    if(MediaFocusActive())return;
    AddControllerPitchInput(Value * 0.72f);
}

void ATGGRebootCharacter::SprintPressed()
{
    GetCharacterMovement()->MaxWalkSpeed = 900.0f;
}

void ATGGRebootCharacter::SprintReleased()
{
    GetCharacterMovement()->MaxWalkSpeed = 620.0f;
}

void ATGGRebootCharacter::ShowPauseOverlay()
{
    if (PauseOverlayWidget.IsValid() || !GEngine || !GEngine->GameViewport)
    {
        return;
    }

    SAssignNew(PauseOverlayWidget, SOverlay)
        + SOverlay::Slot()
        .HAlign(HAlign_Center)
        .VAlign(VAlign_Center)
        [
            SNew(SBorder)
            .Padding(FMargin(28.0f, 20.0f))
            .BorderBackgroundColor(FLinearColor(0.012f, 0.020f, 0.040f, 0.94f))
            [
                SNew(SVerticalBox)
                + SVerticalBox::Slot()
                .AutoHeight()
                .HAlign(HAlign_Center)
                [
                    SNew(STextBlock)
                    .Text(FText::FromString(TEXT("TGG WORLD")))
                    .Font(FCoreStyle::GetDefaultFontStyle("Bold", 34))
                    .ColorAndOpacity(FSlateColor(FLinearColor(0.95f, 0.73f, 0.25f, 1.0f)))
                ]
                + SVerticalBox::Slot()
                .AutoHeight()
                .HAlign(HAlign_Center)
                .Padding(0.0f, 12.0f, 0.0f, 7.0f)
                [
                    SNew(STextBlock)
                    .Text(FText::FromString(TEXT("GAME PAUSED")))
                    .Font(FCoreStyle::GetDefaultFontStyle("Bold", 24))
                ]
                + SVerticalBox::Slot()
                .AutoHeight()
                .HAlign(HAlign_Center)
                [
                    SNew(STextBlock)
                    .Text(FText::FromString(TEXT("ESC  RESUME     |     F10  EXIT")))
                    .Font(FCoreStyle::GetDefaultFontStyle("Regular", 16))
                ]
            ]
        ];

    PauseOverlayWidget->SetVisibility(EVisibility::HitTestInvisible);
    GEngine->GameViewport->AddViewportWidgetContent(PauseOverlayWidget.ToSharedRef(), 1000);
}

void ATGGRebootCharacter::HidePauseOverlay()
{
    if (!PauseOverlayWidget.IsValid())
    {
        return;
    }

    if (GEngine && GEngine->GameViewport)
    {
        GEngine->GameViewport->RemoveViewportWidgetContent(PauseOverlayWidget.ToSharedRef());
    }

    PauseOverlayWidget.Reset();
}

void ATGGRebootCharacter::TogglePause()
{
    if(MediaFocusActive()){MediaFocus();return;}
    if (!IsLocallyControlled())
    {
        return;
    }

    const bool bCurrentlyPaused = UGameplayStatics::IsGamePaused(this);
    if (UGameplayStatics::SetGamePaused(this, !bCurrentlyPaused))
    {
        if (bCurrentlyPaused)
        {
            HidePauseOverlay();
        }
        else
        {
            ShowPauseOverlay();
        }
    }
}

void ATGGRebootCharacter::EndPlay(const EEndPlayReason::Type EndPlayReason)
{
    HidePauseOverlay();
    Super::EndPlay(EndPlayReason);
}

void ATGGRebootCharacter::QuitToDesktop()
{
    if (IsLocallyControlled())
    {
        UKismetSystemLibrary::QuitGame(this, Cast<APlayerController>(GetController()), EQuitPreference::Quit, false);
    }
}


void ATGGRebootCharacter::Tick(float DeltaSeconds)
{
    Super::Tick(DeltaSeconds);
    if(!bTGGMediaAttempted && ATGGHouseMediaQA::Enabled(GetWorld()) && Cast<APlayerController>(Controller))
    {
        bTGGMediaAttempted=true;
        ATGGHouseMediaQA* Media=GetWorld()->SpawnActor<ATGGHouseMediaQA>();
        if(Media&&Media->Initialize(Cast<APlayerController>(Controller)))TGGMediaQA=Media;
        else {
            if(Media)Media->Destroy();
            TGGNativeQA::WriteReceipt(TEXT("{\"schema\":\"tgg.house.media-screen.qa.v1\",\"status\":\"HOLD_SCREEN_GEOMETRY\"}"),TEXT("house-media-qa.json"));
            UE_LOG(LogTemp,Warning,TEXT("TGG_MEDIA screen geometry held"));
        }
    }

    if(!bTGGDoorAuditRan && TGGHouseDoorQA::Enabled(*this) && FParse::Param(FCommandLine::Get(),TEXT("TGGDoorAutoQA")))
    {
        bTGGDoorAuditRan=true;
        TGGHouseDoorQA::RunAudit(*this);
        return;
    }
    const bool bDeniseReview=TGGNativeQA::IsHouseWalkEnabled()&&!bTGGMovementQAEnabled
        &&FParse::Param(FCommandLine::Get(),TEXT("TGGDenisePreviewQA"))
        &&GetWorld()&&TGGNativeQA::IsHouseWalkMap(GetWorld()->GetOutermost()->GetName());
    if(bDeniseReview)
    {
        TGGMovementQAElapsed+=DeltaSeconds;
        if(!bTGGMovementQAStarted)
        {
            APlayerController* PC=Cast<APlayerController>(Controller);
            if(!PC){if(TGGMovementQAElapsed>8.f)FPlatformMisc::RequestExit(false);return;}
            const bool bHair=FParse::Param(FCommandLine::Get(),TEXT("TGGMpfbHairQA"));
            const bool bHigh=FParse::Param(FCommandLine::Get(),TEXT("TGGHairHigh"));
            const bool bPortrait=bHair&&FParse::Param(FCommandLine::Get(),TEXT("TGGHairPortrait"));
            const bool bNia=FParse::Param(FCommandLine::Get(),TEXT("TGGHairNia"));
            const bool bRear=FParse::Param(FCommandLine::Get(),TEXT("TGGHairRear"));
            const bool bPolish=FParse::Param(FCommandLine::Get(),TEXT("TGGMpfbPolishQA"));
            const bool bGroup=FParse::Param(FCommandLine::Get(),TEXT("TGGMpfbCastQA"))||bPolish||(bHair&&!bPortrait);
            if(bHair)
            {
                bool bLoaded=false;
                if(bPortrait)
                {
                    bLoaded=SpawnMpfbHairTier(GetWorld(),bNia?TEXT("Nia"):TEXT("Jordan"),bHigh,FVector(-225,605,3),0.03f,bRear?35.f:180.f,true);
                    for(TActorIterator<APointLight> Light(GetWorld());Light;++Light){if(auto* C=Light->FindComponentByClass<UPointLightComponent>())C->SetVisibility(false);}
                    for(const FVector& Pos:{FVector(-315,465,195),FVector(-135,475,180),FVector(-225,680,208)})
                    { if(APointLight* L=GetWorld()->SpawnActor<APointLight>(Pos,FRotator::ZeroRotator)){auto* C=L->FindComponentByClass<UPointLightComponent>();C->SetMobility(EComponentMobility::Movable);C->SetIntensity(300.f);C->SetAttenuationRadius(450.f);C->SetSourceRadius(35.f);C->SetCastShadows(false);C->SetLightColor(FLinearColor(.94f,.96f,1.f));}}
                }
                else bLoaded=SpawnMpfbHairTier(GetWorld(),TEXT("Denise"),bHigh,FVector(-420,605,3),.05f,180.f,false)
                    &&SpawnMpfbHairTier(GetWorld(),TEXT("Ray"),bHigh,FVector(-290,605,3),.25f,180.f,false)
                    &&SpawnMpfbHairTier(GetWorld(),TEXT("Jordan"),bHigh,FVector(-160,605,3),.47f,180.f,false)
                    &&SpawnMpfbHairTier(GetWorld(),TEXT("Nia"),bHigh,FVector(-30,605,3),.70f,180.f,false);
                if(!bLoaded){UE_LOG(LogTemp,Error,TEXT("TGG_HAIR_QA load failed"));FPlatformMisc::RequestExit(false);return;}
                UE_LOG(LogTemp,Display,TEXT("TGG_HAIR_QA tier=%s portrait=%d rear=%d only_one_tier_submitted"),bHigh?TEXT("high"):TEXT("low"),bPortrait,bRear);
            }
            else if(bPolish)
            {
                const bool bLoaded=SpawnNativeMpfbCandidate(GetWorld(),TEXT("Denise"),TEXT("/Game/TGGWorld/IsolatedImport/DeniseReview_f3ac977591c140ba9090ef8340a69bd9/Denise-walk-review/SkeletalMeshes/"),TEXT("Denise-walk-review_Anim"),{TEXT("Game"),TEXT("bob01_Game"),TEXT("eyebrow001_Game"),TEXT("eyelashes01_Game"),TEXT("female_casualsuit01_Game"),TEXT("high-poly_Game"),TEXT("shoes01_Game")},FVector(-420,605,3),0.05f)
                    && SpawnNativeMpfbCandidate(GetWorld(),TEXT("Ray"),TEXT("/Game/TGGWorld/IsolatedImport/RayReview_3657ae2747a04cdab972e0f4167f3b9f/Ray-walk-review/SkeletalMeshes/"),TEXT("Ray-walk-review_Anim"),{TEXT("Game"),TEXT("short01_Game"),TEXT("eyebrow001_Game"),TEXT("eyelashes01_Game"),TEXT("male_casualsuit05_Game"),TEXT("high-poly_Game"),TEXT("shoes03_Game")},FVector(-290,605,3),0.25f)
                    && SpawnNativeMpfbCandidate(GetWorld(),TEXT("Jordan"),TEXT("/Game/TGGWorld/IsolatedImport/JordanReview_61a9133c926642b785e1b757b2717f79/Jordan-walk-review/SkeletalMeshes/"),TEXT("Jordan-walk-review_Anim"),{TEXT("Game"),TEXT("short04_Game"),TEXT("eyebrow001_Game"),TEXT("eyelashes01_Game"),TEXT("male_casualsuit01_Game"),TEXT("high-poly_Game"),TEXT("shoes05_Game")},FVector(-160,605,3),0.47f)
                    && SpawnNativeMpfbCandidate(GetWorld(),TEXT("Nia"),TEXT("/Game/TGGWorld/IsolatedImport/NiaReview_255817589ee94a0f8397fc91d3fa8f7a/Nia-walk-review/SkeletalMeshes/"),TEXT("Nia-walk-review_Anim"),{TEXT("Game"),TEXT("braid01_Game"),TEXT("eyebrow001_Game"),TEXT("eyelashes01_Game"),TEXT("female_sportsuit01_Game"),TEXT("high-poly_Game"),TEXT("shoes05_Game")},FVector(-30,605,3),0.7f);
                if(!bLoaded){UE_LOG(LogTemp,Error,TEXT("TGG_MPFB_CAST_QA polished cast load failed"));FPlatformMisc::RequestExit(false);return;}
                // Transient review lighting only; no changed level package.
                for(TActorIterator<APointLight> Light(GetWorld());Light;++Light)
                {
                    if(auto* C=Light->FindComponentByClass<UPointLightComponent>()){C->SetIntensity(C->Intensity*0.55f);C->SetSourceRadius(30.f);}
                }
                for(const FVector& FillPos:{FVector(-420,360,170),FVector(-30,360,170)})
                {
                    if(APointLight* Fill=GetWorld()->SpawnActor<APointLight>(FillPos,FRotator::ZeroRotator))
                    {
                        auto* C=Fill->FindComponentByClass<UPointLightComponent>();C->SetMobility(EComponentMobility::Movable);C->SetIntensity(420.f);C->SetAttenuationRadius(650.f);C->SetSourceRadius(35.f);C->SetCastShadows(false);C->SetLightColor(FLinearColor(0.95f,0.97f,1.f));
                    }
                }
            }
            else
            {
                if(!SpawnDenisePrototype(GetWorld(),bGroup?FVector(-385,605,3):FVector(-225,605,3))){UE_LOG(LogTemp,Error,TEXT("TGG_DENISE_QA load/scale failed"));FPlatformMisc::RequestExit(false);return;}
                if(bGroup)
                {
                    const bool bCastLoaded=SpawnNativeMpfbCandidate(GetWorld(),TEXT("Ray"),TEXT("/Game/TGGWorld/IsolatedImport/RayReview_bdc2fd4590fd4a40b09452b4234c38df/Ray-walk-review/SkeletalMeshes/"),TEXT("Ray-walk-review_Anim"),{TEXT("Game"),TEXT("short01_Game"),TEXT("eyebrow001_Game"),TEXT("eyelashes01_Game"),TEXT("male_casualsuit05_Game"),TEXT("high-poly_Game"),TEXT("shoes03_Game")},FVector(-225,605,3),0.28f)
                        && SpawnNativeMpfbCandidate(GetWorld(),TEXT("Nia"),TEXT("/Game/TGGWorld/IsolatedImport/NiaReview_eb13729dc8f344eeaff2c52bf9b68e02/Nia-walk-review/SkeletalMeshes/"),TEXT("Nia-walk-review_Anim"),{TEXT("Game"),TEXT("braid01_Game"),TEXT("eyebrow001_Game"),TEXT("eyelashes01_Game"),TEXT("female_sportsuit01_Game"),TEXT("high-poly_Game"),TEXT("shoes05_Game")},FVector(-65,605,3),0.58f);
                    if(!bCastLoaded){UE_LOG(LogTemp,Error,TEXT("TGG_MPFB_CAST_QA load/scale/animation failed"));FPlatformMisc::RequestExit(false);return;}
                }
            }
            const FVector CamLocation=bPortrait?FVector(-225,505,bNia?150.f:160.f):FVector(-225,375,130);
            const FVector Target=bPortrait?FVector(-225,605,bNia?150.f:160.f):FVector(-225,605,90);
            ACameraActor* ReviewCamera=GetWorld()->SpawnActor<ACameraActor>(CamLocation,(Target-CamLocation).Rotation());
            if(!ReviewCamera){FPlatformMisc::RequestExit(false);return;}
            ReviewCamera->GetCameraComponent()->SetFieldOfView(bPortrait?52.f:(bGroup?100.f:80.f));
            if(bPortrait){auto* Camera=ReviewCamera->GetCameraComponent();Camera->PostProcessSettings.bOverride_AutoExposureBias=true;Camera->PostProcessSettings.AutoExposureBias=-0.65f;Camera->PostProcessSettings.bOverride_BloomIntensity=true;Camera->PostProcessSettings.BloomIntensity=0.f;}
            PC->SetViewTarget(ReviewCamera);
            TGGHouseStartShot=TGGNativeQA::ReceiptPath(TEXT("denise-native-fullbody.png"));
            TGGHouseEndShot=TGGNativeQA::ReceiptPath(TEXT("denise-native-motion-b.png"));
            bTGGMovementQAStarted=true;TGGMovementQAElapsed=0.f;
        }
        if(!bTGGHouseStartShotRequested&&TGGMovementQAElapsed>=4.f)
        {
            bTGGHouseStartShotRequested=true;
            FScreenshotRequest::RequestScreenshot(TGGHouseStartShot,false,false);
        }
        const bool bMotion=FParse::Param(FCommandLine::Get(),TEXT("TGGDeniseMotionQA"));
        if(bMotion&&bTGGHouseStartShotRequested&&!bTGGHouseEndShotRequested&&TGGMovementQAElapsed>=4.35f&&!FScreenshotRequest::IsScreenshotRequested()&&IFileManager::Get().FileSize(*TGGHouseStartShot)>0)
        {
            for(TActorIterator<ASkeletalMeshActor> It(GetWorld());It;++It){auto* C=It->GetSkeletalMeshComponent(); if(C&&C->GetSkeletalMeshAsset()&&C->GetSkeletalMeshAsset()->GetName().EndsWith(TEXT("_Review_Body_Game"))) {if(auto* A=C->GetSingleNodeInstance())UE_LOG(LogTemp,Display,TEXT("TGG_DENISE_QA: %s actual_anim_time=%.3f bone=%s"),*C->GetSkeletalMeshAsset()->GetName(),A->GetCurrentTime(),*C->GetBoneLocation(C->GetBoneName(7)).ToString());}}
            bTGGHouseEndShotRequested=true;FScreenshotRequest::RequestScreenshot(TGGHouseEndShot,false,false);
        }
        if(bTGGHouseStartShotRequested&&IFileManager::Get().FileSize(*TGGHouseStartShot)>0&&!FScreenshotRequest::IsScreenshotRequested()&&(!bMotion||(bTGGHouseEndShotRequested&&IFileManager::Get().FileSize(*TGGHouseEndShot)>0)))
        {
            TGGNativeQA::WriteReceipt(bMotion?TEXT("{\"schema\":\"tgg.native.denise-motion-preview.v1\",\"capture_saved\":true,\"two_motion_frames\":true,\"gameplay_verified\":false}"):TEXT("{\"schema\":\"tgg.native.denise-preview.v1\",\"capture_saved\":true,\"animation_verified\":false}"),TEXT("denise-preview-qa.json"));
            FPlatformMisc::RequestExit(false);
        }
        else if(TGGMovementQAElapsed>15.f)FPlatformMisc::RequestExit(false);
        return;
    }

    // Runtime-only cast review in the existing isolated living room; no actor/package save.
    const bool bCastReview = TGGNativeQA::IsHouseWalkEnabled() && !bTGGMovementQAEnabled
        && FParse::Param(FCommandLine::Get(), TEXT("TGGCastPreviewQA"))
        && GetWorld() && TGGNativeQA::IsHouseWalkMap(GetWorld()->GetOutermost()->GetName());
    if (bCastReview)
    {
        TGGMovementQAElapsed+=DeltaSeconds;
        if (!bTGGMovementQAStarted)
        {
            APlayerController* PC=Cast<APlayerController>(Controller);
            if (!PC)
            {
                if (TGGMovementQAElapsed>8.0f) FPlatformMisc::RequestExit(false);
                return;
            }
            const bool bLoaded =
                SpawnNativeCastCandidate(GetWorld(), TEXT("denise-household-polished"), TEXT("Suit"), FVector(-420,605,3))
                && SpawnNativeCastCandidate(GetWorld(), TEXT("ray-household-polished"), TEXT("Casual"), FVector(-290,605,3))
                && SpawnNativeCastCandidate(GetWorld(), TEXT("nia-household-polished"), TEXT("Punk"), FVector(-160,605,3))
                && SpawnNativeCastCandidate(GetWorld(), TEXT("city-suit-candidate-polished"), TEXT("Suit"), FVector(-30,605,3));
            if (!bLoaded)
            {
                UE_LOG(LogTemp,Error,TEXT("TGG_CAST_QA: candidate load/scale/skeleton failed"));
                FPlatformMisc::RequestExit(false);
                return;
            }
            const FVector CamLocation(-225,375,130);
            ACameraActor* ReviewCamera=GetWorld()->SpawnActor<ACameraActor>(CamLocation,(FVector(-225,605,90)-CamLocation).Rotation());
            if (!ReviewCamera) { FPlatformMisc::RequestExit(false); return; }
            ReviewCamera->GetCameraComponent()->SetFieldOfView(100.0f);
            PC->SetViewTarget(ReviewCamera);
            TGGHouseStartShot=TGGNativeQA::ReceiptPath(TEXT("cast-review.png"));
            bTGGMovementQAStarted=true;
            TGGMovementQAElapsed=0.0f;
        }
        if (!bTGGHouseStartShotRequested && TGGMovementQAElapsed>=4.0f)
        {
            bTGGHouseStartShotRequested=true;
            FScreenshotRequest::RequestScreenshot(TGGHouseStartShot,false,false);
        }
        if (bTGGHouseStartShotRequested && IFileManager::Get().FileSize(*TGGHouseStartShot)>0 && !FScreenshotRequest::IsScreenshotRequested())
        {
            TGGNativeQA::WriteReceipt(TEXT("{\"schema\":\"tgg.native.cast-preview.v1\",\"candidate_count\":4,\"capture_saved\":true,\"final_appearance_verified\":false,\"gameplay_verified\":false}"),TEXT("cast-preview-qa.json"));
            FPlatformMisc::RequestExit(false);
        }
        else if(TGGMovementQAElapsed>12.0f) FPlatformMisc::RequestExit(false);
        return;
    }
    const bool bKeyboardReview=TGGNativeQA::IsHouseWalkEnabled()&&!bTGGMovementQAEnabled&&FParse::Param(FCommandLine::Get(),TEXT("TGGJordanKeyboardQA"))&&FParse::Param(FCommandLine::Get(),TEXT("TGGJordanAvatarQA"))&&GetWorld()&&TGGNativeQA::IsHouseWalkMap(GetWorld()->GetOutermost()->GetName());
    if (bKeyboardReview || (bTGGHouseRenderedQA && (FParse::Param(FCommandLine::Get(), TEXT("TGGHumanAvatarQA")) || FParse::Param(FCommandLine::Get(), TEXT("TGGJordanAvatarQA")))))
    {
        if (UAnimSingleNodeInstance* Anim = GetMesh()->GetSingleNodeInstance())
        {
            const bool bMoving = GetVelocity().Size2D() > 5.0f;
            Anim->SetPlaying(bMoving);
            if (bMoving && GetActorLocation().X > -350.0f && GetActorLocation().X < -280.0f)
            {
                const FString MidShot = TGGNativeQA::ReceiptPath(TEXT("threshold-human-render.png"));
                if (!FScreenshotRequest::IsScreenshotRequested() && IFileManager::Get().FileSize(*MidShot) <= 0)
                {
                    const USkeletalMeshComponent* Human = GetMesh();
                    UE_LOG(LogTemp, Display, TEXT("TGG_HUMAN_QA: THRESHOLD animation_position=%.3f mesh_loc=%s scale=%s bounds_origin=%s bounds_extent=%s bone0=%s visible=%d hidden=%d"),
                        Anim->GetCurrentTime(), *Human->GetComponentLocation().ToString(), *Human->GetComponentScale().ToString(),
                        *Human->Bounds.Origin.ToString(), *Human->Bounds.BoxExtent.ToString(), *Human->GetBoneLocation(Human->GetBoneName(0)).ToString(),
                        Human->IsVisible(), Human->bHiddenInGame);
                    FScreenshotRequest::RequestScreenshot(MidShot, false, false);
                }
            }
        }
    }
    // Visible opt-in demonstration: actual player movement handler, no desktop input injection.
    if(bKeyboardReview && TGGHouseDoorQA::Enabled(*this) && FParse::Param(FCommandLine::Get(),TEXT("TGGDoorLoopQA")))
    {
        if(!MediaFocusActive())TickHouseTour(DeltaSeconds);
        return;
    }

    const bool bDoorShowcase = bKeyboardReview && TGGHouseDoorQA::Enabled(*this)
        && FParse::Param(FCommandLine::Get(),TEXT("TGGDoorShowcaseQA"));
    if(bDoorShowcase)
    {
        if(bTGGShowcaseFinished) return;
        if(!bTGGShowcaseStarted)
        {
            bTGGShowcaseStarted=true;
            TGGShowcaseStart=GetActorLocation();
            if(GEngine)GEngine->AddOnScreenDebugMessage(-1,3.f,FColor::Yellow,TEXT("TGG AI: Preparing the bedroom door"));
        }
        TGGShowcaseElapsed+=DeltaSeconds;
        if(!bTGGShowcaseDoorOpened && TGGShowcaseElapsed>=3.f)
        {
            bTGGShowcaseDoorOpened=TGGHouseDoorQA::Toggle(*this);
            if(!bTGGShowcaseDoorOpened){
                TGGNativeQA::WriteReceipt(TEXT("{\"schema\":\"tgg.house.visible-showcase.v1\",\"status\":\"FAIL_DOOR_OPEN\",\"physical_keyboard_verified\":false}"),TEXT("door-showcase-qa.json"));
                bTGGShowcaseFinished=true;
                if(GEngine)GEngine->AddOnScreenDebugMessage(-1,15.f,FColor::Red,TEXT("TGG AI: Door check held safely"));
                return;
            }
            if(GEngine)GEngine->AddOnScreenDebugMessage(-1,2.f,FColor::Green,TEXT("TGG AI: Bedroom door opened"));
        }
        if(TGGShowcaseElapsed<4.5f)return;
        bTGGShowcaseGrounded &= GetCharacterMovement()->IsMovingOnGround();
        const FVector End=GetActorLocation();
        const bool bReached=End.X>-155.f && FMath::Abs(End.Y-TGGShowcaseStart.Y)<25.f
            && FMath::Abs(End.Z-TGGShowcaseStart.Z)<20.f&&GetCharacterMovement()->IsMovingOnGround();
        if(bReached || TGGShowcaseElapsed>15.f)
        {
            GetCharacterMovement()->StopMovementImmediately();
            const bool bPass=bReached&&bTGGShowcaseGrounded&&FVector::Dist2D(End,TGGShowcaseStart)>390.f;
            const FString Json=FString::Printf(TEXT("{\"schema\":\"tgg.house.visible-showcase.v1\",\"status\":\"%s\",\"mode\":\"visible_simulated_character_movement_handler\",\"door_opened\":true,\"grounded\":%s,\"start\":[%.3f,%.3f,%.3f],\"end\":[%.3f,%.3f,%.3f],\"distance_cm\":%.3f,\"physical_keyboard_verified\":false}"),bPass?TEXT("PASS"):TEXT("FAIL"),bTGGShowcaseGrounded?TEXT("true"):TEXT("false"),TGGShowcaseStart.X,TGGShowcaseStart.Y,TGGShowcaseStart.Z,End.X,End.Y,End.Z,FVector::Dist2D(End,TGGShowcaseStart));
            TGGNativeQA::WriteReceipt(Json,TEXT("door-showcase-qa.json"));
            UE_LOG(LogTemp,Display,TEXT("TGG_VISIBLE_SHOWCASE %s"),*Json);
            if(GEngine)GEngine->AddOnScreenDebugMessage(-1,8.f,bPass?FColor::Green:FColor::Red,bPass?TEXT("TGG AI: Walkthrough complete"):TEXT("TGG AI: Walkthrough held safely"));
            const FString Shot=TGGNativeQA::ReceiptPath(TEXT("door-showcase-hallway.png"));
            if(!FScreenshotRequest::IsScreenshotRequested())FScreenshotRequest::RequestScreenshot(Shot,false,false);
            bTGGShowcaseFinished=true;return;
        }
        MoveForward(0.55f);
        return;
    }

    if(bKeyboardReview && FParse::Param(FCommandLine::Get(),TEXT("TGGJordanKeyboardSmokeQA")))
    {
        TGGMovementQAElapsed+=DeltaSeconds;
        if(!bTGGHouseStartShotRequested&&TGGMovementQAElapsed>=4.f)
        { bTGGHouseStartShotRequested=true;TGGHouseStartShot=TGGNativeQA::ReceiptPath(TEXT("jordan-keyboard-startup.png"));FScreenshotRequest::RequestScreenshot(TGGHouseStartShot,false,false); }
        if(bTGGHouseStartShotRequested&&IFileManager::Get().FileSize(*TGGHouseStartShot)>0&&!FScreenshotRequest::IsScreenshotRequested())
        {
            TGGNativeQA::WriteReceipt(TEXT("{\"schema\":\"tgg.jordan.keyboard-startup.v1\",\"startup_rendered\":true,\"simulated_movement_enabled\":false,\"physical_keyboard_verified\":false}"),TEXT("jordan-keyboard-startup.json"));
            FPlatformMisc::RequestExit(false);
        }
        else if(TGGMovementQAElapsed>12.f)FPlatformMisc::RequestExit(false);
        return;
    }
    if (!bTGGMovementQAEnabled) return;
    if (bTGGMovementQAFinished)
    {
        if (!bTGGHouseRenderedQA) return;
        TGGHouseCaptureWait += DeltaSeconds;
        // Let the real follow camera settle before capturing the hallway.
        if (!bTGGHouseEndShotRequested && TGGHouseCaptureWait >= 0.75f)
        {
            bTGGHouseEndShotRequested = true;
            TGGHouseEndCamera = FollowCamera->GetComponentLocation();
            FScreenshotRequest::RequestScreenshot(TGGHouseEndShot, false, false);
        }
        const bool bCaptured = IFileManager::Get().FileSize(*TGGHouseEndShot) > 0
            && !FScreenshotRequest::IsScreenshotRequested();
        if (bCaptured || TGGHouseCaptureWait >= 7.0f)
        {
            const FString Json = FString::Printf(
                TEXT("{\"schema\":\"tgg.house.render.qa.v1\",\"bedroom_captured\":%s,\"hallway_captured\":%s,\"grounded_each_sampled_tick\":%s,\"start_camera\":[%.3f,%.3f,%.3f],\"end_camera\":[%.3f,%.3f,%.3f],\"physical_keyboard_verified\":false}"),
                IFileManager::Get().FileSize(*TGGHouseStartShot) > 0 ? TEXT("true") : TEXT("false"),
                bCaptured ? TEXT("true") : TEXT("false"),
                bTGGHouseGroundedThroughout ? TEXT("true") : TEXT("false"),
                TGGHouseStartCamera.X,TGGHouseStartCamera.Y,TGGHouseStartCamera.Z,
                TGGHouseEndCamera.X,TGGHouseEndCamera.Y,TGGHouseEndCamera.Z);
            TGGNativeQA::WriteReceipt(Json, TEXT("family-house-render-qa.json"));
            bTGGHouseRenderedQA = false;
            FPlatformMisc::RequestExit(false);
        }
        return;
    }

    TGGMovementQAElapsed += DeltaSeconds;
    if (!Controller)
    {
        if (TGGMovementQAElapsed >= 8.0f)
        {
            WriteMovementQAReceipt(TEXT("BLOCKED_NO_CONTROLLER"), 0.0f);
            if (TGGNativeQA::IsHouseWalkEnabled()) FPlatformMisc::RequestExit(false);
        }
        return;
    }
    if (!bTGGMovementQAStarted)
    {
        // Rendered QA gives the exposure and the follow camera time to settle before capture.
        if (bTGGHouseRenderedQA)
        {
            if (TGGMovementQAElapsed < 4.0f) return;
            if (!bTGGHouseStartShotRequested)
            {
                bTGGHouseStartShotRequested = true;
                TGGHouseStartCamera = FollowCamera->GetComponentLocation();
                FScreenshotRequest::RequestScreenshot(TGGHouseStartShot, false, false);
                return;
            }
            if (IFileManager::Get().FileSize(*TGGHouseStartShot) <= 0 || FScreenshotRequest::IsScreenshotRequested())
            {
                if (TGGMovementQAElapsed >= 12.0f)
                {
                    WriteMovementQAReceipt(TEXT("BLOCKED_RENDER_CAPTURE"), 0.0f);
                    bTGGHouseRenderedQA = false;
                    FPlatformMisc::RequestExit(false);
                }
                return;
            }
        }
        else if (TGGMovementQAElapsed < 1.0f)
        {
            return;
        }
        TGGMovementQAStart = GetActorLocation();
        bTGGMovementQAStarted = true;
        TGGMovementQAMoveSeconds = 0.0f;
        UE_LOG(LogTemp, Display, TEXT("TGG_MOVEMENT_QA: START"));
    }

    if (bTGGHouseRenderedQA)
        bTGGHouseGroundedThroughout &= GetCharacterMovement()->IsMovingOnGround();

    if (TGGMovementQAMoveSeconds < 2.0f)
    {
        // Reuse the actual character movement handler; not keyboard injection.
        MoveForward(1.0f);
        TGGMovementQAMoveSeconds += DeltaSeconds;
        return;
    }

    const float MovedCentimeters = FVector::Dist2D(GetActorLocation(), TGGMovementQAStart);
    if (TGGNativeQA::IsHouseWalkEnabled())
    {
        const FVector End = GetActorLocation();
        const bool bCorrectMap = GetWorld() && TGGNativeQA::IsHouseWalkMap(GetWorld()->GetOutermost()->GetName());
        const bool bSpawn = FMath::Abs(TGGMovementQAStart.X + 560.0) < 30.0
            && FMath::Abs(TGGMovementQAStart.Y + 300.0) < 30.0;
        const bool bCrossed = End.X > -170.0 && FMath::Abs(End.Y - TGGMovementQAStart.Y) < 25.0
            && FMath::Abs(End.Z - TGGMovementQAStart.Z) < 20.0
            && GetCharacterMovement()->IsMovingOnGround();
        const bool bPass = bCorrectMap && bSpawn && bCrossed;
        const FString Json = FString::Printf(
            TEXT("{\"schema\":\"tgg.house.walk.qa.v1\",\"status\":\"%s\",\"mode\":\"simulated_character_movement_handler\",\"physical_keyboard_verified\":false,\"start\":[%.3f,%.3f,%.3f],\"end\":[%.3f,%.3f,%.3f],\"grounded\":%s,\"duration_seconds\":%.3f}"),
            bPass ? TEXT("PASS") : TEXT("FAIL"), TGGMovementQAStart.X, TGGMovementQAStart.Y, TGGMovementQAStart.Z,
            End.X, End.Y, End.Z, GetCharacterMovement()->IsMovingOnGround() ? TEXT("true") : TEXT("false"), TGGMovementQAMoveSeconds);
        const bool bSaved = TGGNativeQA::WriteReceipt(Json, TEXT("family-house-walk-qa.json"));
        bTGGMovementQAFinished = true;
        UE_LOG(LogTemp, Display, TEXT("TGG_HOUSE_QA: %s receipt=%d"), bPass ? TEXT("PASS") : TEXT("FAIL"), bSaved ? 1 : 0);
        if (bTGGHouseRenderedQA)
        {
            GetCharacterMovement()->StopMovementImmediately();
            TGGHouseCaptureWait = 0.0f;
        }
        else FPlatformMisc::RequestExit(false);
        return;
    }
    WriteMovementQAReceipt(MovedCentimeters >= 35.0f ? TEXT("PASS") : TEXT("FAIL_NO_DISPLACEMENT"),
                           MovedCentimeters);
}

void ATGGRebootCharacter::WriteMovementQAReceipt(const TCHAR* Status, float DistanceCm)
{
    bTGGMovementQAFinished = true;
    const FString Path = TGGNativeQA::ReceiptPath(TEXT("movement-qa.json"));
    const FString Json = FString::Printf(
        TEXT("{\n  \"schema\": \"tgg.world.movement.qa.v1\",\n  \"status\": \"%s\",\n  \"mode\": \"opt_in_simulated_character_movement\",\n  \"physical_keyboard_verified\": false,\n  \"distance_cm\": %.3f,\n  \"test_duration_seconds\": %.3f\n}\n"),
        Status, DistanceCm, TGGMovementQAMoveSeconds);
    const bool bSaved = FFileHelper::SaveStringToFile(Json, *Path);
    UE_LOG(LogTemp, Display, TEXT("TGG_MOVEMENT_QA: %s distance_cm=%.1f receipt=%s saved=%d"),
           Status, DistanceCm, *Path, bSaved ? 1 : 0);
}

void ATGGRebootCharacter::InteractWithQADoor()
{
    if(MediaFocusActive())return;
    TGGHouseDoorQA::Toggle(*this);
}


bool ATGGRebootCharacter::ValidateTourRoute(const TArray<FVector>& Points) const
{
    if(Points.Num()<2||!GetWorld()||!GetCapsuleComponent())return false;
    const UCapsuleComponent* C=GetCapsuleComponent();
    const float R=C->GetScaledCapsuleRadius(),H=C->GetScaledCapsuleHalfHeight();
    FCollisionQueryParams Params(SCENE_QUERY_STAT(TGGHouseTour),false,this);
    for(int32 I=1;I<Points.Num();++I)
    {
        FHitResult Hit;
        FVector A=Points[I-1]+FVector(0,0,3), B=Points[I]+FVector(0,0,3);
        if(GetWorld()->SweepSingleByChannel(Hit,A,B,FQuat::Identity,ECC_Pawn,FCollisionShape::MakeCapsule(R,H),Params))return false;
        const int32 N=FMath::Max(1,FMath::CeilToInt(FVector::Dist2D(A,B)/65.f));
        for(int32 J=0;J<=N;++J)
        {
            const FVector P=FMath::Lerp(A,B,float(J)/N);
            FHitResult Floor;
            if(!GetWorld()->LineTraceSingleByChannel(Floor,P,P-FVector(0,0,H+35),ECC_Pawn,Params)
               || Floor.ImpactNormal.Z<0.65f||P.Z-Floor.ImpactPoint.Z<H-15||P.Z-Floor.ImpactPoint.Z>H+20)return false;
        }
    }
    return true;
}
void ATGGRebootCharacter::HoldTour(const TCHAR* Reason)
{
    bTGGLoopHeld=true;
    GetCharacterMovement()->StopMovementImmediately();
    const FString Json=FString::Printf(TEXT("{\"schema\":\"tgg.house.loop-tour.v1\",\"status\":\"HOLD\",\"reason\":\"%s\",\"completed_laps\":%d,\"physical_keyboard_verified\":false}"),Reason,TGGLoopLaps);
    TGGNativeQA::WriteReceipt(Json,TEXT("door-loop-hold.json"));
    UE_LOG(LogTemp,Warning,TEXT("TGG_LOOP_TOUR %s"),*Json);
    if(GEngine)GEngine->AddOnScreenDebugMessage(-1,12.f,FColor::Red,FString::Printf(TEXT("TGG AI tour paused safely: %s"),Reason));
}
void ATGGRebootCharacter::TickHouseTour(float DeltaSeconds)
{
    if(bTGGLoopHeld)return;
    TGGLoopElapsed+=DeltaSeconds;
    if(!bTGGLoopReady)
    {
        if(TGGLoopElapsed<3.f||!Controller){if(TGGLoopElapsed>12.f)HoldTour(TEXT("CONTROLLER_MISSING"));return;}
        TGGLoopOrigin=GetActorLocation();
        if(FVector::Dist2D(TGGLoopOrigin,FVector(-560,-300,0))>35.f||!TGGHouseDoorQA::Toggle(*this)){HoldTour(TEXT("DOOR_OR_SPAWN"));return;}
        const float Z=TGGLoopOrigin.Z;
        const FVector Hall(-160,-300,Z),HallTurn(-160,180,Z),LivingEntry(-160,480,Z),LivingLeft(-320,480,Z),LivingView(-320,530,Z),LivingReturn(-160,530,Z);
        TArray<FVector> Full={TGGLoopOrigin,Hall,HallTurn,LivingEntry,LivingLeft,LivingView,LivingReturn,LivingEntry,HallTurn,Hall,TGGLoopOrigin};
        TArray<FVector> Short={TGGLoopOrigin,Hall,TGGLoopOrigin};
        bTGGLoopExpanded=ValidateTourRoute(Full);
        TGGLoopRoute=bTGGLoopExpanded?Full:Short;
        if(!bTGGLoopExpanded&&!ValidateTourRoute(Short)){HoldTour(TEXT("ROUTE_SWEEP_BLOCKED"));return;}
        bTGGLoopReady=true;TGGLoopIndex=1;TGGLoopPause=1.3f;TGGLoopPrevious=GetActorLocation();
        if(GEngine)GEngine->AddOnScreenDebugMessage(-1,8.f,FColor::Green,bTGGLoopExpanded?TEXT("TGG AI: Bedroom > hallway > living room > repeat"):TEXT("TGG AI: Verified bedroom and hallway loop"));
        UE_LOG(LogTemp,Display,TEXT("TGG_LOOP_ROUTE_PREFLIGHT expanded=%d waypoints=%d"),bTGGLoopExpanded?1:0,TGGLoopRoute.Num());
        return;
    }
    if(!GetCharacterMovement()->IsMovingOnGround()){HoldTour(TEXT("LOST_GROUND"));return;}
    const FVector P=GetActorLocation();
    TGGLoopDistance += FVector::Dist2D(P,TGGLoopPrevious);
    TGGLoopPrevious=P;
    if(TGGLoopPause>0.f){TGGLoopPause-=DeltaSeconds;return;}
    if(!Controller||!TGGLoopRoute.IsValidIndex(TGGLoopIndex)){HoldTour(TEXT("ROUTE_STATE"));return;}
    const FVector Goal=TGGLoopRoute[TGGLoopIndex];
    const float Dist=FVector::Dist2D(P,Goal);
    if(FMath::Abs(P.Z-TGGLoopOrigin.Z)>22.f){HoldTour(TEXT("HEIGHT_DRIFT"));return;}
    if(Dist<18.f)
    {
        GetCharacterMovement()->StopMovementImmediately();
        TGGLoopPause=1.0f;TGGLoopLegElapsed=0.f;TGGLoopStallSeconds=0.f;TGGLoopLastDistance=0.f;
        ++TGGLoopIndex;
        if(TGGLoopIndex>=TGGLoopRoute.Num())
        {
            ++TGGLoopLaps;
            const FString Json=FString::Printf(TEXT("{\"schema\":\"tgg.house.loop-tour.v1\",\"status\":\"PASS\",\"mode\":\"visible_autonomous_character_movement\",\"expanded_living_room_route\":%s,\"completed_laps\":%d,\"grounded\":true,\"distance_cm\":%.3f,\"physical_keyboard_verified\":false}"),bTGGLoopExpanded?TEXT("true"):TEXT("false"),TGGLoopLaps,TGGLoopDistance);
            if(TGGLoopLaps<=2)TGGNativeQA::WriteReceipt(Json,TGGLoopLaps==1?TEXT("door-loop-first-lap.json"):TEXT("door-loop-repeated.json"));
            UE_LOG(LogTemp,Display,TEXT("TGG_LOOP_TOUR %s"),*Json);
            if(GEngine)GEngine->AddOnScreenDebugMessage(-1,3.f,FColor::Green,FString::Printf(TEXT("TGG AI: Tour %d complete - continuing"),TGGLoopLaps));
            TGGLoopIndex=1;TGGLoopPause=2.f;
        }
        else if(bTGGLoopExpanded&&TGGLoopIndex==4&&!FScreenshotRequest::IsScreenshotRequested()&&TGGLoopLaps==0)
        {
            FScreenshotRequest::RequestScreenshot(TGGNativeQA::ReceiptPath(TEXT("loop-living-room.png")),false,false);
        }
        return;
    }
    TGGLoopLegElapsed+=DeltaSeconds;
    if(TGGLoopLegElapsed>18.f){HoldTour(TEXT("LEG_TIMEOUT"));return;}
    const FVector Direction=FVector(Goal.X-P.X,Goal.Y-P.Y,0).GetSafeNormal();
    const float Desired=Direction.Rotation().Yaw;
    FRotator Rotation=Controller->GetControlRotation();
    const float DeltaYaw=FMath::FindDeltaAngleDegrees(Rotation.Yaw,Desired);
    Rotation.Yaw=FMath::UnwindDegrees(Rotation.Yaw+FMath::Clamp(DeltaYaw,-130.f*DeltaSeconds,130.f*DeltaSeconds));
    Controller->SetControlRotation(Rotation);
    if(FMath::Abs(DeltaYaw)>12.f){GetCharacterMovement()->StopMovementImmediately();return;}
    if(TGGLoopLastDistance>0.f&&TGGLoopLastDistance-Dist<0.5f*DeltaSeconds)TGGLoopStallSeconds+=DeltaSeconds;
    else TGGLoopStallSeconds=0.f;
    TGGLoopLastDistance=Dist;
    if(TGGLoopStallSeconds>2.5f){HoldTour(TEXT("OBSTRUCTION"));return;}
    AddMovementInput(Direction,FMath::Clamp(Dist/130.f,0.18f,0.55f));
}


void ATGGRebootCharacter::MediaPower(){if(TGGMediaQA.IsValid())TGGMediaQA->ToggleNearest(GetActorLocation());}
void ATGGRebootCharacter::MediaNext(){if(TGGMediaQA.IsValid())TGGMediaQA->NextNearest(GetActorLocation(),1);}
void ATGGRebootCharacter::MediaPrevious(){if(TGGMediaQA.IsValid())TGGMediaQA->NextNearest(GetActorLocation(),-1);}
void ATGGRebootCharacter::MediaAction(){if(TGGMediaQA.IsValid())TGGMediaQA->ActivateNearest(GetActorLocation());}


bool ATGGRebootCharacter::MediaFocusActive() const{return TGGMediaQA.IsValid()&&TGGMediaQA->IsMonitorFocused();}
void ATGGRebootCharacter::MediaFocus(){if(TGGMediaQA.IsValid()){TGGMediaQA->ToggleMonitorFocus(GetActorLocation());if(MediaFocusActive())GetCharacterMovement()->StopMovementImmediately();}}
void ATGGRebootCharacter::MediaPointerDown(){if(TGGMediaQA.IsValid())TGGMediaQA->PointerPress();}
void ATGGRebootCharacter::MediaPointerUp(){if(TGGMediaQA.IsValid())TGGMediaQA->PointerRelease();}
void ATGGRebootCharacter::MediaTextKey(FKey Key){if(TGGMediaQA.IsValid())TGGMediaQA->TypeKey(Key);}
void ATGGRebootCharacter::MediaGuardedJump(){if(!MediaFocusActive())Jump();}
