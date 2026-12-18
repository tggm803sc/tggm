#pragma once
#include "CoreMinimal.h"
#include "Components/ActorComponent.h"
#include "SpeedHackValidator.generated.h"

UCLASS(ClassGroup=(Custom), meta=(BlueprintSpawnableComponent))
class MULTIPLAYERFRAMEWORK_API USpeedHackValidator : public UActorComponent
{
    GENERATED_BODY()
public:
    USpeedHackValidator();
    UFUNCTION(BlueprintCallable, BlueprintAuthorityOnly)
    bool ValidateServerMovementDelta(const FVector& ClientPosition);
#if !UE_BUILD_SHIPPING
    void TGG_TestReset() { LastVerifiedLocation = GetOwner() ? GetOwner()->GetActorLocation() : FVector::ZeroVector; LastServerReceiptTime = -1.0; }
#endif

protected:
    UPROPERTY(EditDefaultsOnly) float MaximumMovementVelocityBaseline = 1200.0f;
    UPROPERTY(EditDefaultsOnly) float DistanceTolerance = 50.0f;

private:
    FVector LastVerifiedLocation = FVector::ZeroVector;
    double LastServerReceiptTime = -1.0;
};
