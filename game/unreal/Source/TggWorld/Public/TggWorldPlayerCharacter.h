#pragma once
#include "CoreMinimal.h"
#include "GameFramework/Character.h"
#include "TggWorldPlayerCharacter.generated.h"
class UCameraComponent;
class USpringArmComponent;
class UStaticMeshComponent;
UCLASS()
class TGGWORLD_API ATggWorldPlayerCharacter : public ACharacter
{
    GENERATED_BODY()
public:
    ATggWorldPlayerCharacter();
protected:
    virtual void SetupPlayerInputComponent(UInputComponent* PlayerInputComponent) override;
    void MoveForward(float Value);
    void MoveRight(float Value);
    void Turn(float Value);
    void LookUp(float Value);
    UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category="TGG|Camera")
    USpringArmComponent* CameraBoom;
    UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category="TGG|Camera")
    UCameraComponent* FollowCamera;
    UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category="TGG|Blockout")
    UStaticMeshComponent* BlockoutBody;
    UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category="TGG|Blockout")
    UStaticMeshComponent* BlockoutHead;
};
