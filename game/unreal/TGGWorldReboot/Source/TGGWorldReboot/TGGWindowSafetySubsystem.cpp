#include "TGGWindowSafetySubsystem.h"
#include "Engine/Engine.h"
#include "Engine/GameViewportClient.h"
#include "Engine/World.h"
#include "GameFramework/GameUserSettings.h"
#include "GameFramework/PlayerController.h"
#include "InputCoreTypes.h"
#include "TimerManager.h"

void UTGGWindowSafetySubsystem::OnWorldBeginPlay(UWorld& InWorld)
{
    Super::OnWorldBeginPlay(InWorld);
    if (!InWorld.IsGameWorld()) return;
    InWorld.GetTimerManager().SetTimer(
        SafetyTimer, this, &UTGGWindowSafetySubsystem::TickSafety,
        0.10f, true, 1.0f);
}

void UTGGWindowSafetySubsystem::Deinitialize()
{
    if (UWorld* World = GetWorld())
    {
        World->GetTimerManager().ClearTimer(SafetyTimer);
    }
    Super::Deinitialize();
}

void UTGGWindowSafetySubsystem::ReleaseMouse(APlayerController* PC)
{
    if (!PC) return;
    FInputModeGameAndUI Mode;
    Mode.SetLockMouseToViewportBehavior(EMouseLockMode::DoNotLock);
    Mode.SetHideCursorDuringCapture(false);
    PC->SetInputMode(Mode);
    PC->bShowMouseCursor = true;
    if (GEngine && GEngine->GameViewport)
    {
        GEngine->GameViewport->SetMouseCaptureMode(EMouseCaptureMode::NoCapture);
    }
    bMouseReleased = true;
    bMouseInitialized = true;
}

void UTGGWindowSafetySubsystem::TickSafety()
{
    UWorld* World = GetWorld();
    if (!World || !World->IsGameWorld()) return;
    APlayerController* PC = World->GetFirstPlayerController();
    if (!PC) return;

    if (!bWindowApplied && GEngine)
    {
        if (UGameUserSettings* Settings = GEngine->GetGameUserSettings())
        {
            Settings->SetFullscreenMode(EWindowMode::Windowed);
            Settings->SetScreenResolution(FIntPoint(1280, 720));
            Settings->ApplySettings(false);
            Settings->SaveSettings();
            bWindowApplied = true;
        }
    }
    if (!bMouseInitialized)
    {
        // A playable game must take keyboard input from the first frame.
        // F2 remains the explicit way to release the mouse for Creator Studio.
        FInputModeGameOnly Mode;
        PC->SetInputMode(Mode);
        PC->bShowMouseCursor = false;
        if (GEngine && GEngine->GameViewport)
        {
            GEngine->GameViewport->SetMouseCaptureMode(EMouseCaptureMode::CaptureDuringMouseDown);
        }
        bMouseReleased = false;
        bMouseInitialized = true;
    }

    // Escape and F10 quit from TGGRebootCharacter; do not steal Escape for the mouse.
    bEscapeDown = PC->IsInputKeyDown(EKeys::Escape);
    if (PC->WasInputKeyJustPressed(EKeys::F2))
    {
        ReleaseMouse(PC);
    }

    // Optional F1 gameplay mouse-look. Escape always frees the pointer again.
    const bool bF1 = PC->IsInputKeyDown(EKeys::F1);
    if (bF1 && !bF1Down)
    {
        FInputModeGameOnly Mode;
        PC->SetInputMode(Mode);
        PC->bShowMouseCursor = false;
        if (GEngine && GEngine->GameViewport)
        {
            GEngine->GameViewport->SetMouseCaptureMode(
                EMouseCaptureMode::CaptureDuringMouseDown);
        }
        bMouseReleased = false;
    }
    bF1Down = bF1;
}
