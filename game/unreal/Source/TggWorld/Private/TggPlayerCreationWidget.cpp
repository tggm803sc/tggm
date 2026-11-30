#include "TggPlayerCreationWidget.h"

#include "TggPlayerProfileSaveGame.h"
#include "Blueprint/WidgetTree.h"
#include "Components/Border.h"
#include "Components/Button.h"
#include "Components/CanvasPanel.h"
#include "Components/CanvasPanelSlot.h"
#include "Components/ComboBoxString.h"
#include "Components/EditableTextBox.h"
#include "Components/TextBlock.h"
#include "Components/VerticalBox.h"
#include "Components/VerticalBoxSlot.h"
#include "Kismet/GameplayStatics.h"

namespace
{
    const FString PlayerProfileSlot = TEXT("TGG_Player_Profile");
}

void UTggPlayerCreationWidget::NativeConstruct()
{
    Super::NativeConstruct();
    if (!WidgetTree->RootWidget) BuildInterface();
    LoadExistingProfile();
}

void UTggPlayerCreationWidget::BuildInterface()
{
    UCanvasPanel* Canvas = WidgetTree->ConstructWidget<UCanvasPanel>(UCanvasPanel::StaticClass(), TEXT("Canvas"));
    WidgetTree->RootWidget = Canvas;

    UBorder* Panel = WidgetTree->ConstructWidget<UBorder>(UBorder::StaticClass(), TEXT("PlayerPanel"));
    Panel->SetBrushColor(FLinearColor(0.035f, 0.045f, 0.06f, 0.96f));
    Panel->SetPadding(FMargin(26.0f));
    UCanvasPanelSlot* PanelSlot = Canvas->AddChildToCanvas(Panel);
    PanelSlot->SetAnchors(FAnchors(0.5f, 0.5f, 0.5f, 0.5f));
    PanelSlot->SetAlignment(FVector2D(0.5f, 0.5f));
    PanelSlot->SetAutoSize(true);

    UVerticalBox* Stack = WidgetTree->ConstructWidget<UVerticalBox>(UVerticalBox::StaticClass(), TEXT("PlayerStack"));
    Panel->SetContent(Stack);

    const auto AddLabel = [this, Stack](const FName Name, const FString& Text, const FLinearColor Color)
    {
        UTextBlock* Label = WidgetTree->ConstructWidget<UTextBlock>(UTextBlock::StaticClass(), Name);
        Label->SetText(FText::FromString(Text));
        Label->SetColorAndOpacity(FSlateColor(Color));
        UVerticalBoxSlot* Slot = Stack->AddChildToVerticalBox(Label);
        Slot->SetPadding(FMargin(0.0f, 0.0f, 0.0f, 9.0f));
        return Label;
    };

    AddLabel(TEXT("Title"), TEXT("TGG WORLD  /  CREATE YOUR PLAYER"), FLinearColor(0.78f, 1.0f, 0.0f));
    AddLabel(TEXT("Subtitle"), TEXT("Choose your identity. Your career begins in Cordell."), FLinearColor::White);

    AddLabel(TEXT("PlayerNameLabel"), TEXT("PLAYER NAME"), FLinearColor(0.65f, 0.72f, 0.8f));
    PlayerNameInput = WidgetTree->ConstructWidget<UEditableTextBox>(UEditableTextBox::StaticClass(), TEXT("PlayerName"));
    PlayerNameInput->SetHintText(FText::FromString(TEXT("Player name")));
    Stack->AddChildToVerticalBox(PlayerNameInput)->SetPadding(FMargin(0.0f, 4.0f, 0.0f, 8.0f));

    AddLabel(TEXT("CareerLabel"), TEXT("CAREER PATH"), FLinearColor(0.65f, 0.72f, 0.8f));
    CareerSelect = WidgetTree->ConstructWidget<UComboBoxString>(UComboBoxString::StaticClass(), TEXT("CareerSelect"));
    CareerSelect->AddOption(TEXT("artist"));
    CareerSelect->AddOption(TEXT("producer"));
    CareerSelect->AddOption(TEXT("dj"));
    CareerSelect->AddOption(TEXT("actor-filmmaker"));
    CareerSelect->AddOption(TEXT("content-creator"));
    CareerSelect->AddOption(TEXT("entertainment-entrepreneur"));
    CareerSelect->AddOption(TEXT("event-promoter"));
    CareerSelect->SetSelectedOption(TEXT("artist"));
    Stack->AddChildToVerticalBox(CareerSelect)->SetPadding(FMargin(0.0f, 4.0f, 0.0f, 8.0f));

    AddLabel(TEXT("BackgroundLabel"), TEXT("BACKGROUND"), FLinearColor(0.65f, 0.72f, 0.8f));
    BackgroundSelect = WidgetTree->ConstructWidget<UComboBoxString>(UComboBoxString::StaticClass(), TEXT("BackgroundSelect"));
    BackgroundSelect->AddOption(TEXT("independent"));
    BackgroundSelect->AddOption(TEXT("local-scene"));
    BackgroundSelect->AddOption(TEXT("music-family"));
    BackgroundSelect->AddOption(TEXT("film-school"));
    BackgroundSelect->AddOption(TEXT("self-made"));
    BackgroundSelect->SetSelectedOption(TEXT("independent"));
    Stack->AddChildToVerticalBox(BackgroundSelect)->SetPadding(FMargin(0.0f, 4.0f, 0.0f, 8.0f));

    AddLabel(TEXT("AvatarStyleLabel"), TEXT("AVATAR LOOK"), FLinearColor(0.65f, 0.72f, 0.8f));
    AvatarStyleSelect = WidgetTree->ConstructWidget<UComboBoxString>(UComboBoxString::StaticClass(), TEXT("AvatarStyleSelect"));
    AvatarStyleSelect->AddOption(TEXT("streetwear"));
    AvatarStyleSelect->AddOption(TEXT("studio"));
    AvatarStyleSelect->AddOption(TEXT("executive"));
    AvatarStyleSelect->AddOption(TEXT("cinematic"));
    AvatarStyleSelect->SetSelectedOption(TEXT("streetwear"));
    Stack->AddChildToVerticalBox(AvatarStyleSelect)->SetPadding(FMargin(0.0f, 4.0f, 0.0f, 8.0f));

    StatusText = AddLabel(TEXT("Status"), TEXT("Profile saves to this device."), FLinearColor(0.65f, 0.72f, 0.8f));
    StartButton = WidgetTree->ConstructWidget<UButton>(UButton::StaticClass(), TEXT("StartButton"));
    UTextBlock* ButtonText = WidgetTree->ConstructWidget<UTextBlock>(UTextBlock::StaticClass(), TEXT("StartButtonText"));
    ButtonText->SetText(FText::FromString(TEXT("ENTER TGG WORLD")));
    StartButton->AddChild(ButtonText);
    Stack->AddChildToVerticalBox(StartButton)->SetPadding(FMargin(0.0f, 8.0f, 0.0f, 0.0f));
    StartButton->OnClicked.AddDynamic(this, &UTggPlayerCreationWidget::CommitProfile);
}

void UTggPlayerCreationWidget::LoadExistingProfile()
{
    if (!UGameplayStatics::DoesSaveGameExist(PlayerProfileSlot, 0)) return;
    UTggPlayerProfileSaveGame* Save = Cast<UTggPlayerProfileSaveGame>(
        UGameplayStatics::LoadGameFromSlot(PlayerProfileSlot, 0));
    if (!Save) return;
    PlayerNameInput->SetText(FText::FromString(Save->PlayerName));
    CareerSelect->SetSelectedOption(Save->Career);
    BackgroundSelect->SetSelectedOption(Save->Background);
    AvatarStyleSelect->SetSelectedOption(Save->AvatarStyle);
}

void UTggPlayerCreationWidget::CommitProfile()
{
    const FString PlayerName = PlayerNameInput->GetText().ToString().TrimStartAndEnd();
    if (PlayerName.Len() < 2)
    {
        StatusText->SetText(FText::FromString(TEXT("Enter at least two characters for your player name.")));
        return;
    }

    UTggPlayerProfileSaveGame* Save = Cast<UTggPlayerProfileSaveGame>(
        UGameplayStatics::CreateSaveGameObject(UTggPlayerProfileSaveGame::StaticClass()));
    if (!Save)
    {
        StatusText->SetText(FText::FromString(TEXT("Could not create the player save.")));
        return;
    }

    Save->PlayerName = PlayerName.Left(24);
    Save->Career = CareerSelect->GetSelectedOption();
    Save->Background = BackgroundSelect->GetSelectedOption();
    Save->AvatarStyle = AvatarStyleSelect->GetSelectedOption();
    if (!UGameplayStatics::SaveGameToSlot(Save, PlayerProfileSlot, 0))
    {
        StatusText->SetText(FText::FromString(TEXT("Profile save failed. Try again.")));
        return;
    }

    OnProfileCommitted.Broadcast();
}
