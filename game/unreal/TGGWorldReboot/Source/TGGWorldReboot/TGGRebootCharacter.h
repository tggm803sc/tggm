#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Character.h"
#include "TGGRebootCharacter.generated.h"

class USpringArmComponent;
class UCameraComponent;
class UStaticMeshComponent;
class SWidget;

UCLASS()
class TGGWORLDREBOOT_API ATGGRebootCharacter : public ACharacter
{
    GENERATED_BODY()

public:
    ATGGRebootCharacter();

    virtual void Tick(float DeltaSeconds) override;

protected:
    virtual void BeginPlay() override;
    virtual void EndPlay(const EEndPlayReason::Type EndPlayReason) override;
    virtual void SetupPlayerInputComponent(UInputComponent* PlayerInputComponent) override;

private:
    UPROPERTY(VisibleAnywhere)
    TObjectPtr<USpringArmComponent> CameraBoom;

    UPROPERTY(VisibleAnywhere)
    TObjectPtr<UCameraComponent> FollowCamera;

    UPROPERTY(VisibleAnywhere)
    TObjectPtr<UStaticMeshComponent> BodyVisual;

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
    TObjectPtr<UStaticMeshComponent> HoodieShell;

    UPROPERTY(VisibleAnywhere)
    TObjectPtr<UStaticMeshComponent> WaistBand;

    UPROPERTY(VisibleAnywhere)
    TObjectPtr<UStaticMeshComponent> ChainAccent;

    UPROPERTY(VisibleAnywhere)
    TObjectPtr<UStaticMeshComponent> ShoulderLayer;

    void MoveForward(float Value);
    void MoveRight(float Value);
    void Turn(float Value);
    void LookUp(float Value);
    void SprintPressed();
    void SprintReleased();
    void TogglePause();
    void ShowPauseOverlay();
    void HidePauseOverlay();
    TSharedPtr<SWidget> PauseOverlayWidget;
    void QuitToDesktop();
    void InteractWithQADoor();
    bool bTGGDoorAuditRan = false;
    bool bTGGShowcaseStarted = false;
    bool bTGGShowcaseDoorOpened = false;
    bool bTGGShowcaseGrounded = true;
    bool bTGGShowcaseFinished = false;
    float TGGShowcaseElapsed = 0.f;
    FVector TGGShowcaseStart = FVector::ZeroVector;

    // Only active with the -TGGMovementQA command line flag.
    bool bTGGMovementQAEnabled = false;
    bool bTGGMovementQAFinished = false;
    bool bTGGMovementQAStarted = false;
    float TGGMovementQAElapsed = 0.0f;
    float TGGMovementQAMoveSeconds = 0.0f;
    FVector TGGMovementQAStart = FVector::ZeroVector;

    // Explicit rendered house QA only; screenshots stay in this run's Saved/TGGQA directory.
    bool bTGGHouseRenderedQA = false;
    bool bTGGHouseStartShotRequested = false;
    bool bTGGHouseEndShotRequested = false;
    bool bTGGHouseGroundedThroughout = true;
    float TGGHouseCaptureWait = 0.0f;
    FString TGGHouseStartShot;
    FString TGGHouseEndShot;
    FVector TGGHouseStartCamera = FVector::ZeroVector;
    FVector TGGHouseEndCamera = FVector::ZeroVector;
    void WriteMovementQAReceipt(const TCHAR* Status, float DistanceCm);
};
