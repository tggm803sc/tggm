#pragma once
#include "CoreMinimal.h"
#include "Subsystems/WorldSubsystem.h"
#include "TimerManager.h"
#include "TGGWorldIntroSubsystem.generated.h"

class UTGGWorldIntroWidget;

UCLASS()
class TGGWORLDREBOOT_API UTGGWorldIntroSubsystem : public UWorldSubsystem
{
    GENERATED_BODY()
public:
    virtual void OnWorldBeginPlay(UWorld& InWorld) override;
    virtual void Deinitialize() override;
private:
    FTimerHandle IntroTimer;
    UPROPERTY(Transient) TObjectPtr<UTGGWorldIntroWidget> Intro;
    void OpenIntro();
};
