#include "TggWorldPlayerCharacter.h"
#include "TggPlayerProfileSaveGame.h"
#include "Kismet/GameplayStatics.h"
#include "Camera/CameraComponent.h"
#include "Components/CapsuleComponent.h"
#include "Components/StaticMeshComponent.h"
#include "GameFramework/CharacterMovementComponent.h"
#include "GameFramework/SpringArmComponent.h"
#include "UObject/ConstructorHelpers.h"

ATggWorldPlayerCharacter::ATggWorldPlayerCharacter()
{
    PrimaryActorTick.bCanEverTick = false;
    bUseControllerRotationPitch = false;
    bUseControllerRotationYaw = false;
    bUseControllerRotationRoll = false;
    GetCharacterMovement()->bOrientRotationToMovement = true;
    GetCharacterMovement()->RotationRate = FRotator(0.0f, 540.0f, 0.0f);
    GetCharacterMovement()->MaxWalkSpeed = 420.0f;

    CameraBoom = CreateDefaultSubobject<USpringArmComponent>(TEXT("CameraBoom"));
    CameraBoom->SetupAttachment(GetRootComponent());
    CameraBoom->TargetArmLength = 420.0f;
    CameraBoom->bUsePawnControlRotation = true;
    FollowCamera = CreateDefaultSubobject<UCameraComponent>(TEXT("FollowCamera"));
    FollowCamera->SetupAttachment(CameraBoom, USpringArmComponent::SocketName);
    FollowCamera->bUsePawnControlRotation = false;

    BlockoutBody = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("BlockoutBody"));
    BlockoutBody->SetupAttachment(GetCapsuleComponent());
    BlockoutBody->SetCollisionEnabled(ECollisionEnabled::NoCollision);
    BlockoutBody->SetRelativeLocation(FVector(0.0f, 0.0f, -8.0f));
    BlockoutBody->SetRelativeScale3D(FVector(0.38f, 0.38f, 0.85f));
    BlockoutHead = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("BlockoutHead"));
    BlockoutHead->SetupAttachment(GetCapsuleComponent());
    BlockoutHead->SetCollisionEnabled(ECollisionEnabled::NoCollision);
    BlockoutHead->SetRelativeLocation(FVector(0.0f, 0.0f, 72.0f));
    BlockoutHead->SetRelativeScale3D(FVector(0.28f, 0.28f, 0.28f));

    static ConstructorHelpers::FObjectFinder<UStaticMesh> CylinderMesh(TEXT("/Engine/BasicShapes/Cylinder.Cylinder"));
    if (CylinderMesh.Succeeded()) BlockoutBody->SetStaticMesh(CylinderMesh.Object);
    static ConstructorHelpers::FObjectFinder<UStaticMesh> SphereMesh(TEXT("/Engine/BasicShapes/Sphere.Sphere"));
    if (SphereMesh.Succeeded()) BlockoutHead->SetStaticMesh(SphereMesh.Object);
}

void ATggWorldPlayerCharacter::PossessedBy(AController* NewController)
{
    Super::PossessedBy(NewController);
    LoadLocalPlayerProfile();
}

void ATggWorldPlayerCharacter::OnRep_Controller()
{
    Super::OnRep_Controller();
    LoadLocalPlayerProfile();
}

void ATggWorldPlayerCharacter::RefreshPlayerProfile()
{
    LoadLocalPlayerProfile();
}

void ATggWorldPlayerCharacter::LoadLocalPlayerProfile()
{
    if (!IsLocallyControlled()) return;

    UTggPlayerProfileSaveGame* Save = Cast<UTggPlayerProfileSaveGame>(
        UGameplayStatics::LoadGameFromSlot(TEXT("TGG_Player_Profile"), 0));
    if (!Save) return;

    PlayerName = Save->PlayerName;
    Career = Save->Career;
    Background = Save->Background;
    AvatarStyle = Save->AvatarStyle;
}

void ATggWorldPlayerCharacter::SetupPlayerInputComponent(UInputComponent* PlayerInputComponent)
{
    Super::SetupPlayerInputComponent(PlayerInputComponent);
    check(PlayerInputComponent);
    PlayerInputComponent->BindAxis(TEXT("MoveForward"), this, &ATggWorldPlayerCharacter::MoveForward);
    PlayerInputComponent->BindAxis(TEXT("MoveRight"), this, &ATggWorldPlayerCharacter::MoveRight);
    PlayerInputComponent->BindAxis(TEXT("Turn"), this, &ATggWorldPlayerCharacter::Turn);
    PlayerInputComponent->BindAxis(TEXT("LookUp"), this, &ATggWorldPlayerCharacter::LookUp);
}
void ATggWorldPlayerCharacter::MoveForward(const float Value)
{
    if (!Controller || FMath::IsNearlyZero(Value)) return;
    const FRotator YawRotation(0.0f, Controller->GetControlRotation().Yaw, 0.0f);
    AddMovementInput(FRotationMatrix(YawRotation).GetUnitAxis(EAxis::X), Value);
}
void ATggWorldPlayerCharacter::MoveRight(const float Value)
{
    if (!Controller || FMath::IsNearlyZero(Value)) return;
    const FRotator YawRotation(0.0f, Controller->GetControlRotation().Yaw, 0.0f);
    AddMovementInput(FRotationMatrix(YawRotation).GetUnitAxis(EAxis::Y), Value);
}
void ATggWorldPlayerCharacter::Turn(const float Value) { AddControllerYawInput(Value); }
void ATggWorldPlayerCharacter::LookUp(const float Value) { AddControllerPitchInput(Value); }
