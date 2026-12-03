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

    FString CareerLabel(const FString& Id)
    {
        if (Id == TEXT("artist")) return TEXT("Recording Artist");
        if (Id == TEXT("producer")) return TEXT("Music Producer");
        if (Id == TEXT("dj")) return TEXT("DJ / Performer");
        if (Id == TEXT("actor-filmmaker")) return TEXT("Actor / Filmmaker");
        if (Id == TEXT("content-creator")) return TEXT("Content Creator");
        if (Id == TEXT("entertainment-entrepreneur")) return TEXT("Entertainment Entrepreneur");
        if (Id == TEXT("event-promoter")) return TEXT("Event Promoter");
        return TEXT("Recording Artist");
    }

    FString CareerId(const FString& Label)
    {
        if (Label == TEXT("Music Producer")) return TEXT("producer");
        if (Label == TEXT("DJ / Performer")) return TEXT("dj");
        if (Label == TEXT("Actor / Filmmaker")) return TEXT("actor-filmmaker");
        if (Label == TEXT("Content Creator")) return TEXT("content-creator");
        if (Label == TEXT("Entertainment Entrepreneur")) return TEXT("entertainment-entrepreneur");
        if (Label == TEXT("Event Promoter")) return TEXT("event-promoter");
        return TEXT("artist");
    }

    FString BackgroundLabel(const FString& Id)
    {
        if (Id == TEXT("local-scene")) return TEXT("Local scene connections");
        if (Id == TEXT("music-family")) return TEXT("Music family");
        if (Id == TEXT("film-school")) return TEXT("Film school");
        if (Id == TEXT("self-made")) return TEXT("Self-made creator");
        return TEXT("Independent grind");
    }

    FString BackgroundId(const FString& Label)
    {
        if (Label == TEXT("Local scene connections")) return TEXT("local-scene");
        if (Label == TEXT("Music family")) return TEXT("music-family");
        if (Label == TEXT("Film school")) return TEXT("film-school");
        if (Label == TEXT("Self-made creator")) return TEXT("self-made");
        return TEXT("independent");
    }

    FString AvatarStyleLabel(const FString& Id)
    {
        if (Id == TEXT("studio")) return TEXT("Studio creative");
        if (Id == TEXT("executive")) return TEXT("Executive");
        if (Id == TEXT("cinematic")) return TEXT("Cinematic");
        return TEXT("Streetwear");
    }

    FString AvatarStyleId(const FString& Label)
    {
        if (Label == TEXT("Studio creative")) return TEXT("studio");
        if (Label == TEXT("Executive")) return TEXT("executive");
        if (Label == TEXT("Cinematic")) return TEXT("cinematic");
        return TEXT("streetwear");
    }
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
    PlayerNameInput->SetText(FText::FromString(TEXT("The Getta")));
    Stack->AddChildToVerticalBox(PlayerNameInput)->SetPadding(FMargin(0.0f, 4.0f, 0.0f, 8.0f));

    AddLabel(TEXT("CareerLabel"), TEXT("CAREER PATH"), FLinearColor(0.65f, 0.72f, 0.8f));
    CareerSelect = WidgetTree->ConstructWidget<UComboBoxString>(UComboBoxString::StaticClass(), TEXT("CareerSelect"));
    CareerSelect->AddOption(TEXT("Recording Artist"));
    CareerSelect->AddOption(TEXT("Music Producer"));
    CareerSelect->AddOption(TEXT("DJ / Performer"));
    CareerSelect->AddOption(TEXT("Actor / Filmmaker"));
    CareerSelect->AddOption(TEXT("Content Creator"));
    CareerSelect->AddOption(TEXT("Entertainment Entrepreneur"));
    CareerSelect->AddOption(TEXT("Event Promoter"));
    CareerSelect->SetSelectedOption(TEXT("Recording Artist"));
    Stack->AddChildToVerticalBox(CareerSelect)->SetPadding(FMargin(0.0f, 4.0f, 0.0f, 8.0f));

    AddLabel(TEXT("BackgroundLabel"), TEXT("BACKGROUND"), FLinearColor(0.65f, 0.72f, 0.8f));
    BackgroundSelect = WidgetTree->ConstructWidget<UComboBoxString>(UComboBoxString::StaticClass(), TEXT("BackgroundSelect"));
    BackgroundSelect->AddOption(TEXT("Independent grind"));
    BackgroundSelect->AddOption(TEXT("Local scene connections"));
    BackgroundSelect->AddOption(TEXT("Music family"));
    BackgroundSelect->AddOption(TEXT("Film school"));
    BackgroundSelect->AddOption(TEXT("Self-made creator"));
    BackgroundSelect->SetSelectedOption(TEXT("Independent grind"));
    Stack->AddChildToVerticalBox(BackgroundSelect)->SetPadding(FMargin(0.0f, 4.0f, 0.0f, 8.0f));

    AddLabel(TEXT("AvatarStyleLabel"), TEXT("AVATAR LOOK"), FLinearColor(0.65f, 0.72f, 0.8f));
    AvatarStyleSelect = WidgetTree->ConstructWidget<UComboBoxString>(UComboBoxString::StaticClass(), TEXT("AvatarStyleSelect"));
    AvatarStyleSelect->AddOption(TEXT("Streetwear"));
    AvatarStyleSelect->AddOption(TEXT("Studio creative"));
    AvatarStyleSelect->AddOption(TEXT("Executive"));
    AvatarStyleSelect->AddOption(TEXT("Cinematic"));
    AvatarStyleSelect->SetSelectedOption(TEXT("Streetwear"));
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
    CareerSelect->SetSelectedOption(CareerLabel(Save->Career));
    BackgroundSelect->SetSelectedOption(BackgroundLabel(Save->Background));
    AvatarStyleSelect->SetSelectedOption(AvatarStyleLabel(Save->AvatarStyle));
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
    Save->Career = CareerId(CareerSelect->GetSelectedOption());
    Save->Background = BackgroundId(BackgroundSelect->GetSelectedOption());
    Save->AvatarStyle = AvatarStyleId(AvatarStyleSelect->GetSelectedOption());
    if (!UGameplayStatics::SaveGameToSlot(Save, PlayerProfileSlot, 0))
    {
        StatusText->SetText(FText::FromString(TEXT("Profile save failed. Try again.")));
        return;
    }

    OnProfileCommitted.Broadcast();
}
