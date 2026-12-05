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

    UFUNCTION(BlueprintCallable, Category="TGG|Career")
    void RefreshPlayerProfile();
protected:
    virtual void PossessedBy(AController* NewController) override;
    virtual void OnRep_Controller() override;
    virtual void SetupPlayerInputComponent(UInputComponent* PlayerInputComponent) override;

    UPROPERTY(VisibleInstanceOnly, BlueprintReadOnly, Category="TGG|Career")
    FString PlayerName = TEXT("The Getta");
    UPROPERTY(VisibleInstanceOnly, BlueprintReadOnly, Category="TGG|Career")
    FString Career = TEXT("artist");
    UPROPERTY(VisibleInstanceOnly, BlueprintReadOnly, Category="TGG|Career")
    FString Background = TEXT("independent");
    UPROPERTY(VisibleInstanceOnly, BlueprintReadOnly, Category="TGG|Career")
    FString AvatarStyle = TEXT("streetwear");
    void LoadLocalPlayerProfile();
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
