#include "TGGWorldIntroWidget.h"
#include "Blueprint/WidgetTree.h"
#include "Blueprint/WidgetBlueprintLibrary.h"
#include "Components/Border.h"
#include "Components/CanvasPanel.h"
#include "Components/CanvasPanelSlot.h"
#include "Components/Button.h"
#include "Components/ButtonSlot.h"
#include "Components/TextBlock.h"
#include "Components/VerticalBox.h"
#include "Components/VerticalBoxSlot.h"
#include "GameFramework/PlayerController.h"
#include "InputCoreTypes.h"
#include "Kismet/KismetSystemLibrary.h"

namespace
{
    const FLinearColor Gold(0.98f, 0.73f, 0.13f, 1.0f);
    const FLinearColor Lime(0.72f, 1.0f, 0.02f, 1.0f);
    const FLinearColor White(0.95f, 0.95f, 0.90f, 1.0f);
    const FLinearColor Muted(0.59f, 0.63f, 0.66f, 1.0f);
}

void UTGGWorldIntroWidget::NativeOnInitialized()
{
    Super::NativeOnInitialized();
    SetIsFocusable(true);
    if (!WidgetTree) return;

    UCanvasPanel* Root = WidgetTree->ConstructWidget<UCanvasPanel>();
    WidgetTree->RootWidget = Root;

    UBorder* Veil = WidgetTree->ConstructWidget<UBorder>();
    Veil->SetBrushColor(FLinearColor(0.005f, 0.008f, 0.020f, 0.96f));
    UCanvasPanelSlot* VeilSlot = Root->AddChildToCanvas(Veil);
    VeilSlot->SetAnchors(FAnchors(0.f, 0.f, 1.f, 1.f));
    VeilSlot->SetOffsets(FMargin(0.f));

    UBorder* GoldEdge = WidgetTree->ConstructWidget<UBorder>();
    GoldEdge->SetBrushColor(FLinearColor(0.48f, 0.33f, 0.08f, 0.96f));
    UCanvasPanelSlot* EdgeSlot = Root->AddChildToCanvas(GoldEdge);
    EdgeSlot->SetAnchors(FAnchors(.5f, .5f));
    EdgeSlot->SetAlignment(FVector2D(.5f, .5f));
    EdgeSlot->SetSize(FVector2D(718.f, 544.f));
    EdgeSlot->SetPosition(FVector2D::ZeroVector);

    UBorder* Inside = WidgetTree->ConstructWidget<UBorder>();
    Inside->SetBrushColor(FLinearColor(0.024f, 0.028f, 0.038f, 1.f));
    Inside->SetPadding(FMargin(32.f, 24.f));
    GoldEdge->SetContent(Inside);

    UVerticalBox* Panel = WidgetTree->ConstructWidget<UVerticalBox>();
    Inside->SetContent(Panel);

    auto AddText = [&](const FString& Message, float Size, const FLinearColor& Color, float Pad)
    {
        UTextBlock* Line = WidgetTree->ConstructWidget<UTextBlock>();
        Line->SetText(FText::FromString(Message));
        Line->SetColorAndOpacity(FSlateColor(Color));
        Line->SetJustification(ETextJustify::Center);
        FSlateFontInfo Font = Line->GetFont();
        Font.Size = FMath::RoundToInt(Size);
        Line->SetFont(Font);
        Panel->AddChildToVerticalBox(Line)->SetPadding(FMargin(4.f, Pad));
        return Line;
    };

    AddText(TEXT("TRU GO GETTA  //  GAME STUDIO"), 15.f, Gold, 5.f);
    AddText(TEXT("TGG  WORLD"), 58.f, White, 1.f);
    AddText(TEXT("CITY REBOOT  |  WORLDWIDE EDITION"), 18.f, Lime, 3.f);
    AddText(TEXT("MUSIC     CARS     FASHION     REAL ESTATE     WORLDWIDE"), 12.f, Muted, 12.f);

    auto AddButton = [&](const FString& Label, const FLinearColor& Background, void(UTGGWorldIntroWidget::*Handler)())
    {
        UButton* Button = WidgetTree->ConstructWidget<UButton>();
        Button->SetBackgroundColor(Background);
        UTextBlock* Title = WidgetTree->ConstructWidget<UTextBlock>();
        Title->SetText(FText::FromString(Label));
        Title->SetColorAndOpacity(FSlateColor(FLinearColor::Black));
        Title->SetJustification(ETextJustify::Center);
        FSlateFontInfo Font = Title->GetFont();
        Font.Size = 19;
        Title->SetFont(Font);
        Button->AddChild(Title);
        if (UButtonSlot* ChildSlot = Cast<UButtonSlot>(Title->Slot))
        {
            ChildSlot->SetPadding(FMargin(12.f, 9.f));
            ChildSlot->SetHorizontalAlignment(HAlign_Center);
        }
        Panel->AddChildToVerticalBox(Button)->SetPadding(FMargin(42.f, 6.f));
        return Button;
    };

    UButton* Play = AddButton(TEXT("ENTER WORLD  /  CONTINUE"), Gold, &UTGGWorldIntroWidget::EnterWorld);
    Play->OnClicked.AddDynamic(this, &UTGGWorldIntroWidget::EnterWorld);
    UButton* Controls = AddButton(TEXT("CONTROLS  +  SETTINGS"), Lime, &UTGGWorldIntroWidget::DisplayControls);
    Controls->OnClicked.AddDynamic(this, &UTGGWorldIntroWidget::DisplayControls);
    UButton* Exit = AddButton(TEXT("EXIT TO DESKTOP"), FLinearColor(.56f, .58f, .60f, 1.f), &UTGGWorldIntroWidget::QuitWorld);
    Exit->OnClicked.AddDynamic(this, &UTGGWorldIntroWidget::QuitWorld);

    HelpText = AddText(TEXT("PRESS ENTER TO PLAY  |  ESC TO QUIT"), 13.f, Muted, 9.f);
    AddText(TEXT("YOUR EXISTING PROGRESS IS PRESERVED"), 12.f, Gold, 1.f);
}

FReply UTGGWorldIntroWidget::NativeOnKeyDown(const FGeometry& Geometry, const FKeyEvent& Event)
{
    const FKey Key = Event.GetKey();
    // Do not consume the player's first movement key while the intro has UI-only focus.
    // Starting play requires an explicit Enter or Space key.
    if (Key == EKeys::Enter || Key == EKeys::SpaceBar)
    {
        EnterWorld();
        return FReply::Handled();
    }
    if (Key == EKeys::Escape || Key == EKeys::F10)
    {
        QuitWorld();
        return FReply::Handled();
    }
    return Super::NativeOnKeyDown(Geometry, Event);
}

void UTGGWorldIntroWidget::EnterWorld()
{
    APlayerController* PC = GetOwningPlayer();
    RemoveFromParent();
    if (PC)
    {
        PC->SetInputMode(FInputModeGameOnly());
        PC->bShowMouseCursor = false;
        PC->SetIgnoreMoveInput(false);
        PC->SetIgnoreLookInput(false);
        UWidgetBlueprintLibrary::SetFocusToGameViewport();
    }
}

void UTGGWorldIntroWidget::DisplayControls()
{
    if (HelpText)
    {
        HelpText->SetText(FText::FromString(
            TEXT("WASD MOVE  |  MOUSE LOOK  |  SHIFT SPRINT  |  SPACE JUMP\n")
            TEXT("F1 CAPTURE  |  F2 FREE MOUSE  |  ESC / F10 QUIT")));
    }
}

void UTGGWorldIntroWidget::QuitWorld()
{
    UKismetSystemLibrary::QuitGame(this, GetOwningPlayer(), EQuitPreference::Quit, false);
}
