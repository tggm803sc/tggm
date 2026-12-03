#include "TggWorldPlayerController.h"

#include "TggPlayerCreationWidget.h"
#include "TggWorldPlayerCharacter.h"
#include "Blueprint/UserWidget.h"

void ATggWorldPlayerController::BeginPlay()
{
    Super::BeginPlay();
    if (!IsLocalController()) return;

    PlayerCreationWidget = CreateWidget<UTggPlayerCreationWidget>(this, UTggPlayerCreationWidget::StaticClass());
    if (!PlayerCreationWidget) return;

    PlayerCreationWidget->OnProfileCommitted.AddDynamic(this, &ATggWorldPlayerController::OnPlayerProfileCommitted);
    PlayerCreationWidget->AddToViewport(100);
    FInputModeUIOnly InputMode;
    InputMode.SetWidgetToFocus(PlayerCreationWidget->TakeWidget());
    SetInputMode(InputMode);
    bShowMouseCursor = true;
}

void ATggWorldPlayerController::OnPlayerProfileCommitted()
{
    if (ATggWorldPlayerCharacter* Player = Cast<ATggWorldPlayerCharacter>(GetPawn()))
    {
        Player->RefreshPlayerProfile();
    }
    if (PlayerCreationWidget)
    {
        PlayerCreationWidget->RemoveFromParent();
        PlayerCreationWidget = nullptr;
    }
    SetInputMode(FInputModeGameOnly());
    bShowMouseCursor = false;
}
