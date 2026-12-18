#pragma once
#include "CoreMinimal.h"

namespace TGGNetAssert
{
    FORCEINLINE bool RequireAuthority(const AActor* Owner, const TCHAR* Context)
    {
        return ensureAlwaysMsgf(Owner && Owner->HasAuthority(), TEXT("%s: authority required"), Context);
    }

    FORCEINLINE bool RequireFiniteDirection(const FVector& Direction, const TCHAR* Context)
    {
        const bool bFinite = FMath::IsFinite(Direction.X) && FMath::IsFinite(Direction.Y) && FMath::IsFinite(Direction.Z);
        return ensureAlwaysMsgf(bFinite && !Direction.IsNearlyZero(), TEXT("%s: invalid direction"), Context);
    }

    FORCEINLINE bool RequirePositive(int32 Value, const TCHAR* Context)
    {
        return ensureAlwaysMsgf(Value > 0, TEXT("%s: positive value required"), Context);
    }

    FORCEINLINE bool RequireRange(const FVector& A, const FVector& B, float MaxDistance, const TCHAR* Context)
    {
        return ensureAlwaysMsgf(
            MaxDistance >= 0.0f && FVector::DistSquared(A,B) <= FMath::Square(MaxDistance),
            TEXT("%s: range validation failed"), Context);
    }
}
