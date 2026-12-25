#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Character.h"
#include "TGGRebootCharacter.generated.h"

class USpringArmComponent;
class UCameraComponent;
class UStaticMeshComponent;
class SWidget;
class ATGGHouseMediaQA;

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
    TWeakObjectPtr<ATGGHouseMediaQA> TGGMediaQA;
    bool bTGGMediaAttempted=false;
    void MediaPower();
    void MediaNext();
    void MediaPrevious();
    void MediaAction();
    bool MediaFocusActive() const;
    void MediaFocus();
    void MediaPointerDown();
    void MediaPointerUp();
    void MediaTextKey(FKey Key);
    void MediaGuardedJump();
    void TickHouseTour(float DeltaSeconds);
    bool ValidateTourRoute(const TArray<FVector>& Points) const;
    void HoldTour(const TCHAR* Reason);
    TArray<FVector> TGGLoopRoute;
    bool bTGGLoopReady=false;
    bool bTGGLoopHeld=false;
    bool bTGGLoopExpanded=false;
    int32 TGGLoopIndex=0;
    int32 TGGLoopLaps=0;
    float TGGLoopElapsed=0.f;
    float TGGLoopPause=0.f;
    float TGGLoopLegElapsed=0.f;
    float TGGLoopDistance=0.f;
    float TGGLoopLastDistance=0.f;
    float TGGLoopStallSeconds=0.f;
    FVector TGGLoopOrigin=FVector::ZeroVector;
    FVector TGGLoopPrevious=FVector::ZeroVector;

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

