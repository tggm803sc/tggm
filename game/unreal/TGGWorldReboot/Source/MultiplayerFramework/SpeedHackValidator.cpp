#include "SpeedHackValidator.h"

USpeedHackValidator::USpeedHackValidator()
{
    PrimaryComponentTick.bCanEverTick = false;
}

bool USpeedHackValidator::ValidateServerMovementDelta(const FVector& ClientPosition)
{
    AActor* Owner = GetOwner();
    if (!Owner || !Owner->HasAuthority()) return false;

    const double Now = GetWorld()->GetTimeSeconds();
    if (LastServerReceiptTime < 0.0)
    {
        LastVerifiedLocation = Owner->GetActorLocation();
        LastServerReceiptTime = Now;
        return true;
    }

    const double Delta = Now - LastServerReceiptTime;
    if (Delta <= 0.0 || Delta > 2.0)
    {
        return false;
    }

    const float Distance = FVector::Dist(ClientPosition, LastVerifiedLocation);
    const float MaxAllowed = MaximumMovementVelocityBaseline * static_cast<float>(Delta) + DistanceTolerance;
    if (Distance > MaxAllowed)
    {
        Owner->SetActorLocation(LastVerifiedLocation, false, nullptr, ETeleportType::TeleportPhysics);
        LastServerReceiptTime = Now;
        return false;
    }

    LastVerifiedLocation = ClientPosition;
    LastServerReceiptTime = Now;
    return true;
}
