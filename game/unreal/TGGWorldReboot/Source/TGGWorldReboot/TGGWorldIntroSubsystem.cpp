#include "TGGWorldIntroSubsystem.h"
#include "TGGWorldIntroWidget.h"
#include "Blueprint/UserWidget.h"
#include "Engine/World.h"
#include "GameFramework/PlayerController.h"

void UTGGWorldIntroSubsystem::OnWorldBeginPlay(UWorld& InWorld)
{
    Super::OnWorldBeginPlay(InWorld);
    if (!InWorld.IsGameWorld() || InWorld.GetNetMode() == NM_DedicatedServer) return;
    InWorld.GetTimerManager().SetTimer(IntroTimer, this, &UTGGWorldIntroSubsystem::OpenIntro, 1.4f, false);
}

void UTGGWorldIntroSubsystem::OpenIntro()
{
    UWorld* World = GetWorld();
    APlayerController* PC = World ? World->GetFirstPlayerController() : nullptr;
    if (!PC || !PC->IsLocalController() || Intro) return;
    Intro = CreateWidget<UTGGWorldIntroWidget>(PC, UTGGWorldIntroWidget::StaticClass());
    if (!Intro) return;
    Intro->AddToViewport(1000);
    PC->SetInputMode(FInputModeUIOnly());
    PC->bShowMouseCursor = true;
    Intro->SetKeyboardFocus();
}

void UTGGWorldIntroSubsystem::Deinitialize()
{
    if (UWorld* World = GetWorld()) World->GetTimerManager().ClearTimer(IntroTimer);
    if (Intro) Intro->RemoveFromParent();
    Intro = nullptr;
    Super::Deinitialize();
}
