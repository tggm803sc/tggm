#pragma once
#include "CoreMinimal.h"
#include "Subsystems/WorldSubsystem.h"
#include "TimerManager.h"
#include "TGGNativeQAPolicy.h"
#include "TGGWorldIntroSubsystem.generated.h"

class UTGGWorldIntroWidget;

UCLASS()
class TGGWORLDREBOOT_API UTGGWorldIntroSubsystem : public UWorldSubsystem
{
    GENERATED_BODY()
public:
    virtual bool ShouldCreateSubsystem(UObject* Outer) const override
    {
        return !TGGNativeQA::IsHouseWalkEnabled() && Super::ShouldCreateSubsystem(Outer);
    }
    virtual void OnWorldBeginPlay(UWorld& InWorld) override;
    virtual void Deinitialize() override;
private:
    FTimerHandle IntroTimer;
    UPROPERTY(Transient) TObjectPtr<UTGGWorldIntroWidget> Intro;
    void OpenIntro();
};
