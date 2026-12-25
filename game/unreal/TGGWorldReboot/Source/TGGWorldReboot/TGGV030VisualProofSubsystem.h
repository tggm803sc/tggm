#pragma once

#include "CoreMinimal.h"
#include "Subsystems/WorldSubsystem.h"
#include "TGGNativeQAPolicy.h"
#include "TGGV030VisualProofSubsystem.generated.h"

UCLASS()
class TGGWORLDREBOOT_API UTGGV030VisualProofSubsystem : public UWorldSubsystem
{
    GENERATED_BODY()

public:
    virtual bool ShouldCreateSubsystem(UObject* Outer) const override
    {
        return !TGGNativeQA::IsHouseWalkEnabled() && Super::ShouldCreateSubsystem(Outer);
    }
    virtual void OnWorldBeginPlay(UWorld& InWorld) override;

private:
    void CaptureVisualProof();
};
