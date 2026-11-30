#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Character.h"
#include "InputActionValue.h"
#include "TggWorldCharacter.generated.h"

class UCameraComponent;
class UInputAction;
class UInputMappingContext;
class USpringArmComponent;

/**
 * First-person identity / third-person movement foundation for TGG World.
 * Input assets are assigned in the Unreal editor; no external service is required.
 */
UCLASS()
class TGGWORLD_API ATggWorldCharacter : public ACharacter
{
    GENERATED_BODY()

public:
    ATggWorldCharacter();

protected:
    virtual void BeginPlay() override;
    virtual void SetupPlayerInputComponent(UInputComponent* PlayerInputComponent) override;

    UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "TGG|Camera")
    TObjectPtr<USpringArmComponent> CameraBoom;

    UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "TGG|Camera")
    TObjectPtr<UCameraComponent> FollowCamera;

    UPROPERTY(EditDefaultsOnly, BlueprintReadOnly, Category = "TGG|Input")
    TObjectPtr<UInputMappingContext> DefaultMappingContext;

    UPROPERTY(EditDefaultsOnly, BlueprintReadOnly, Category = "TGG|Input")
    TObjectPtr<UInputAction> MoveAction;

    UPROPERTY(EditDefaultsOnly, BlueprintReadOnly, Category = "TGG|Input")
    TObjectPtr<UInputAction> LookAction;

    UPROPERTY(EditDefaultsOnly, BlueprintReadOnly, Category = "TGG|Input")
    TObjectPtr<UInputAction> JumpAction;

    UPROPERTY(EditDefaultsOnly, BlueprintReadOnly, Category = "TGG|Input")
    TObjectPtr<UInputAction> SprintAction;

private:
    void Move(const FInputActionValue& Value);
    void Look(const FInputActionValue& Value);
    void StartSprint();
    void StopSprint();

    UPROPERTY(EditDefaultsOnly, Category = "TGG|Movement", meta = (ClampMin = "100.0"))
    float WalkSpeed = 500.0f;

    UPROPERTY(EditDefaultsOnly, Category = "TGG|Movement", meta = (ClampMin = "100.0"))
    float SprintSpeed = 760.0f;
};
