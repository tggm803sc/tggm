#pragma once
// Draw with your own world-space FWidgetRenderer. No UWidget, desktop capture, I/O or networking.
#include "CoreMinimal.h"
#include "TGGInWorldOSState.h"
#include "Input/Events.h"
#include "Input/Reply.h"
#include "InputCoreTypes.h"
#include "Styling/CoreStyle.h"
#include "Widgets/SCompoundWidget.h"
#include "Widgets/SBoxPanel.h"
#include "Widgets/Input/SButton.h"
#include "Widgets/Layout/SBorder.h"
#include "Widgets/Layout/SBox.h"
#include "Widgets/Layout/SScrollBox.h"
#include "Widgets/Layout/SWidgetSwitcher.h"
#include "Widgets/Text/STextBlock.h"

namespace TGGInWorldOS
{
inline FLinearColor Ink() { return FLinearColor(0.012f, 0.016f, 0.024f, 1.0f); }
inline FLinearColor Panel() { return FLinearColor(0.035f, 0.043f, 0.058f, 1.0f); }
inline FLinearColor Gold() { return FLinearColor(0.87f, 0.61f, 0.24f, 1.0f); }
inline FLinearColor Muted() { return FLinearColor(0.48f, 0.54f, 0.62f, 1.0f); }
inline FText AsText(const char* Value) { return FText::FromString(FString(UTF8_TO_TCHAR(Value))); }
inline FText AsText(const std::string& Value) { return AsText(Value.c_str()); }
inline FSlateFontInfo Font(int32 Size, bool Bold = false)
{
    return FCoreStyle::GetDefaultFontStyle(Bold ? FName(TEXT("Bold")) : FName(TEXT("Regular")), Size);
}
inline TSharedRef<SWidget> Text(const TCHAR* Value, int32 Size, FLinearColor Color, bool Bold = false)
{
    return SNew(STextBlock)
        .Text(FText::FromString(Value)).Font(Font(Size, Bold)).ColorAndOpacity(FSlateColor(Color));
}
inline TSharedRef<SWidget> CommandButton(const TSharedRef<FState>& State, const TCHAR* Caption, ECommand Command)
{
    return SNew(SButton)
        .ButtonColorAndOpacity(FLinearColor(0.10f, 0.12f, 0.16f, 1.0f))
        .ContentPadding(FMargin(8.0f, 3.0f))
        .OnClicked_Lambda([State, Command]() { State->Apply(Command); return FReply::Handled(); })
        [ Text(Caption, 12, Gold(), true) ];
}
inline TSharedRef<SWidget> AppTile(const TSharedRef<FState>& State, EApp App, const TCHAR* Subtitle)
{
    return SNew(SButton)
        .ButtonColorAndOpacity_Lambda([State, App]()
        {
            const bool Selected = State->GetSelectedApp() == App;
            return Selected ? FLinearColor(0.39f, 0.26f, 0.09f, 1.0f)
                            : FLinearColor(0.12f, 0.14f, 0.18f, 1.0f);
        })
        .ContentPadding(FMargin(13.0f, 7.0f))
        .OnClicked_Lambda([State, App]() { State->OpenApp(App); return FReply::Handled(); })
        [
            SNew(SVerticalBox)
            + SVerticalBox::Slot().AutoHeight()
            [
                SNew(STextBlock).Text(AsText(FState::AppName(App))).Font(Font(18, true))
                    .ColorAndOpacity(FSlateColor(Gold()))
            ]
            + SVerticalBox::Slot().AutoHeight().Padding(0.0f, 3.0f, 0.0f, 0.0f)
            [ Text(Subtitle, 12, FLinearColor::White) ]
        ];
}

class SMonitor final : public SCompoundWidget
{
public:
    SLATE_BEGIN_ARGS(SMonitor) {}
        SLATE_ARGUMENT(TSharedPtr<FState>, Model)
    SLATE_END_ARGS()

    void Construct(const FArguments& InArgs)
    {
        check(InArgs._Model.IsValid());
        Model = InArgs._Model;
        const TSharedRef<FState> State = Model.ToSharedRef();

        const TSharedRef<SWidget> Home = SNew(SVerticalBox)
            + SVerticalBox::Slot().AutoHeight().Padding(0.0f, 0.0f, 0.0f, 4.0f)
            [ Text(TEXT("Good morning, Jordan"), 22, FLinearColor::White, true) ]
            + SVerticalBox::Slot().AutoHeight().Padding(0.0f, 0.0f, 0.0f, 7.0f)
            [ Text(TEXT("Family House | Offline entertainment workspace"), 12, Muted()) ]
            + SVerticalBox::Slot().FillHeight(1.0f).Padding(0.0f, 0.0f, 0.0f, 5.0f)
            [
                SNew(SHorizontalBox)
                + SHorizontalBox::Slot().FillWidth(1.0f).Padding(0.0f, 0.0f, 5.0f, 0.0f)
                [ AppTile(State, EApp::Notes, TEXT("Ideas and quick reminders")) ]
                + SHorizontalBox::Slot().FillWidth(1.0f)
                [ AppTile(State, EApp::Files, TEXT("Fictional local documents")) ]
            ]
            + SVerticalBox::Slot().FillHeight(1.0f)
            [
                SNew(SHorizontalBox)
                + SHorizontalBox::Slot().FillWidth(1.0f).Padding(0.0f, 0.0f, 5.0f, 0.0f)
                [ AppTile(State, EApp::Studio, TEXT("Demo session tracker")) ]
                + SHorizontalBox::Slot().FillWidth(1.0f)
                [ AppTile(State, EApp::Weather, TEXT("Simulated Chester forecast")) ]
            ];

        const TSharedRef<SWidget> Notes = SNew(SVerticalBox)
            + SVerticalBox::Slot().AutoHeight()
            [ Text(TEXT("TGG Notes  /  Quick draft"), 21, Gold(), true) ]
            + SVerticalBox::Slot().AutoHeight().Padding(0.0f, 4.0f)
            [ Text(TEXT("Type printable text while the monitor is focused. Session only."), 12, Muted()) ]
            + SVerticalBox::Slot().FillHeight(1.0f).Padding(0.0f, 4.0f)
            [
                SNew(SBorder).BorderImage(FCoreStyle::Get().GetBrush(TEXT("WhiteBrush")))
                    .BorderBackgroundColor(Panel()).Padding(10.0f)
                [
                    SNew(SScrollBox)
                    + SScrollBox::Slot()
                    [
                        SNew(STextBlock)
                            .Text_Lambda([State]() { return AsText(State->GetNote()); })
                            .Font(Font(17)).ColorAndOpacity(FSlateColor(FLinearColor::White))
                            .AutoWrapText(true).WrapTextAt(560.0f)
                    ]
                ]
            ]
            + SVerticalBox::Slot().AutoHeight()
            [
                SNew(SHorizontalBox)
                + SHorizontalBox::Slot().AutoWidth().Padding(0.0f, 0.0f, 7.0f, 0.0f)
                [ CommandButton(State, TEXT("New line"), ECommand::Action) ]
                + SHorizontalBox::Slot().AutoWidth()
                [ CommandButton(State, TEXT("Erase last"), ECommand::Erase) ]
                + SHorizontalBox::Slot().FillWidth(1.0f).HAlign(HAlign_Right).VAlign(VAlign_Center)
                [
                    SNew(STextBlock)
                        .Text_Lambda([State]() { return FText::FromString(FString::Printf(TEXT("%d / 220"), static_cast<int32>(State->GetNote().size()))); })
                        .Font(Font(12)).ColorAndOpacity(FSlateColor(Muted()))
                ]
            ];

        const TSharedRef<SWidget> Files = SNew(SVerticalBox)
            + SVerticalBox::Slot().AutoHeight()
            [ Text(TEXT("TGG Files  /  Sample documents"), 21, Gold(), true) ]
            + SVerticalBox::Slot().AutoHeight().Padding(0.0f, 9.0f)
            [
                SNew(STextBlock)
                    .Text_Lambda([State]() { return AsText(State->FileName()); })
                    .Font(Font(18, true)).ColorAndOpacity(FSlateColor(FLinearColor::White))
            ]
            + SVerticalBox::Slot().FillHeight(1.0f)
            [
                SNew(SBorder).BorderImage(FCoreStyle::Get().GetBrush(TEXT("WhiteBrush")))
                    .BorderBackgroundColor(Panel()).Padding(12.0f)
                [
                    SNew(STextBlock)
                        .Text_Lambda([State]() { return AsText(State->FileBody()); })
                        .Font(Font(16)).ColorAndOpacity(FSlateColor(FLinearColor::White))
                        .AutoWrapText(true).WrapTextAt(550.0f)
                ]
            ]
            + SVerticalBox::Slot().AutoHeight().Padding(0.0f, 6.0f, 0.0f, 0.0f)
            [ CommandButton(State, TEXT("Next sample file"), ECommand::Action) ];

        const TSharedRef<SWidget> Studio = SNew(SVerticalBox)
            + SVerticalBox::Slot().AutoHeight()
            [ Text(TEXT("TGG Studio  /  Home session"), 21, Gold(), true) ]
            + SVerticalBox::Slot().AutoHeight().Padding(0.0f, 7.0f)
            [ Text(TEXT("Project: First Demo    |    Session tracker, not audio recording"), 13, Muted()) ]
            + SVerticalBox::Slot().FillHeight(1.0f)
            [
                SNew(SBorder).BorderImage(FCoreStyle::Get().GetBrush(TEXT("WhiteBrush")))
                    .BorderBackgroundColor(Panel()).Padding(15.0f)
                [
                    SNew(SVerticalBox)
                    + SVerticalBox::Slot().AutoHeight()
                    [
                        SNew(STextBlock)
                            .Text_Lambda([State]() { return FText::FromString(FString::Printf(TEXT("TAKE %02d / READY"), State->GetStudioTake())); })
                            .Font(Font(29, true)).ColorAndOpacity(FSlateColor(Gold()))
                    ]
                    + SVerticalBox::Slot().AutoHeight().Padding(0.0f, 10.0f)
                    [ Text(TEXT("Arrangement    [========----------]"), 15, FLinearColor::White) ]
                    + SVerticalBox::Slot().AutoHeight()
                    [ Text(TEXT("Vocal notes    [====--------------]"), 15, FLinearColor::White) ]
                ]
            ]
            + SVerticalBox::Slot().AutoHeight().Padding(0.0f, 5.0f, 0.0f, 0.0f)
            [ CommandButton(State, TEXT("Prepare next take"), ECommand::Action) ];

        const TSharedRef<SWidget> Weather = SNew(SVerticalBox)
            + SVerticalBox::Slot().AutoHeight()
            [ Text(TEXT("TGG Weather  /  Game forecast"), 21, Gold(), true) ]
            + SVerticalBox::Slot().FillHeight(1.0f).Padding(0.0f, 8.0f)
            [
                SNew(SBorder).BorderImage(FCoreStyle::Get().GetBrush(TEXT("WhiteBrush")))
                    .BorderBackgroundColor(Panel()).Padding(16.0f)
                [
                    SNew(SVerticalBox)
                    + SVerticalBox::Slot().AutoHeight()
                    [
                        SNew(STextBlock)
                            .Text_Lambda([State]() { return AsText(State->WeatherSummary()); })
                            .Font(Font(24, true)).ColorAndOpacity(FSlateColor(Gold()))
                            .AutoWrapText(true).WrapTextAt(540.0f)
                    ]
                    + SVerticalBox::Slot().AutoHeight().Padding(0.0f, 10.0f)
                    [ Text(TEXT("Fictional in-game conditions. No live weather feed."), 13, Muted()) ]
                ]
            ]
            + SVerticalBox::Slot().AutoHeight()
            [ CommandButton(State, TEXT("Next forecast period"), ECommand::Action) ];

        ChildSlot
        [
            SNew(SBox).WidthOverride(640.0f).HeightOverride(346.0f)
            [
                SNew(SBorder).BorderImage(FCoreStyle::Get().GetBrush(TEXT("WhiteBrush")))
                    .BorderBackgroundColor_Lambda([State]() { return State->IsPowered() ? Ink() : FLinearColor::Black; })
                    .Padding(9.0f)
                [
                    SNew(SWidgetSwitcher)
                        .WidgetIndex_Lambda([State]() { return State->IsPowered() ? 1 : 0; })
                    + SWidgetSwitcher::Slot()
                    [
                        SNew(SBorder).BorderImage(FCoreStyle::Get().GetBrush(TEXT("WhiteBrush")))
                            .BorderBackgroundColor(FLinearColor::Black)
                            .HAlign(HAlign_Center).VAlign(VAlign_Center)
                        [ CommandButton(State, TEXT("MONITOR OFF | POWER ON"), ECommand::Power) ]
                    ]
                    + SWidgetSwitcher::Slot()
                    [
                        SNew(SVerticalBox)
                        + SVerticalBox::Slot().AutoHeight().Padding(0.0f, 0.0f, 0.0f, 6.0f)
                        [
                            SNew(SBorder).BorderImage(FCoreStyle::Get().GetBrush(TEXT("WhiteBrush")))
                                .BorderBackgroundColor(Panel()).Padding(FMargin(10.0f, 7.0f))
                            [
                                SNew(SHorizontalBox)
                                + SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center)
                                [ Text(TEXT("TGG OS"), 22, Gold(), true) ]
                                + SHorizontalBox::Slot().FillWidth(1.0f).Padding(10.0f, 0.0f).VAlign(VAlign_Center)
                                [
                                    SNew(STextBlock)
                                        .Text_Lambda([State]() { return State->IsHome() ? FText::FromString(TEXT("DESKTOP")) : AsText(FState::AppName(State->GetSelectedApp())); })
                                        .Font(Font(12, true)).ColorAndOpacity(FSlateColor(Muted()))
                                ]
                                + SHorizontalBox::Slot().AutoWidth().Padding(0.0f, 0.0f, 10.0f, 0.0f).VAlign(VAlign_Center)
                                [
                                    SNew(STextBlock).Text_Lambda([State]() { return AsText(State->GetClock()); })
                                        .Font(Font(16, true)).ColorAndOpacity(FSlateColor(FLinearColor::White))
                                ]
                                + SHorizontalBox::Slot().AutoWidth().Padding(0.0f, 0.0f, 5.0f, 0.0f)
                                [ CommandButton(State, TEXT("Home"), ECommand::Home) ]
                                + SHorizontalBox::Slot().AutoWidth()
                                [ CommandButton(State, TEXT("Power"), ECommand::Power) ]
                            ]
                        ]
                        + SVerticalBox::Slot().FillHeight(1.0f).Padding(4.0f, 2.0f)
                        [
                            SNew(SWidgetSwitcher)
                                .WidgetIndex_Lambda([State]() { return State->IsHome() ? 0 : 1 + static_cast<int32>(State->GetSelectedApp()); })
                            + SWidgetSwitcher::Slot()[ Home ]
                            + SWidgetSwitcher::Slot()[ Notes ]
                            + SWidgetSwitcher::Slot()[ Files ]
                            + SWidgetSwitcher::Slot()[ Studio ]
                            + SWidgetSwitcher::Slot()[ Weather ]
                        ]
                        + SVerticalBox::Slot().AutoHeight().Padding(0.0f, 5.0f, 0.0f, 0.0f)
                        [
                            SNew(SHorizontalBox)
                            + SHorizontalBox::Slot().AutoWidth().Padding(0.0f, 0.0f, 5.0f, 0.0f)
                            [ CommandButton(State, TEXT("Prev"), ECommand::PreviousApp) ]
                            + SHorizontalBox::Slot().AutoWidth().Padding(0.0f, 0.0f, 5.0f, 0.0f)
                            [ CommandButton(State, TEXT("Next"), ECommand::NextApp) ]
                            + SHorizontalBox::Slot().AutoWidth()
                            [ CommandButton(State, TEXT("Action"), ECommand::Action) ]
                            + SHorizontalBox::Slot().FillWidth(1.0f).VAlign(VAlign_Center).HAlign(HAlign_Right)
                            [ Text(TEXT("LOCAL SESSION  |  F10 POWER"), 11, Muted(), true) ]
                        ]
                    ]
                ]
            ]
        ];
    }

    virtual bool SupportsKeyboardFocus() const override { return true; }
    virtual FReply OnKeyDown(const FGeometry&, const FKeyEvent& Event) override
    {
        if (!Model.IsValid()) return FReply::Unhandled();
        const FKey Key = Event.GetKey();
        if (Key == EKeys::F10) Model->Apply(ECommand::Power);
        else if (Key == EKeys::Escape || Key == EKeys::Home) Model->Apply(ECommand::Home);
        else if (Key == EKeys::Right || Key == EKeys::Tab) Model->Apply(ECommand::NextApp);
        else if (Key == EKeys::Left) Model->Apply(ECommand::PreviousApp);
        else if (Key == EKeys::Enter) Model->Apply(ECommand::Action);
        else if (Key == EKeys::BackSpace) Model->Apply(ECommand::Erase);
        else return FReply::Unhandled();
        return FReply::Handled();
    }
    virtual FReply OnKeyChar(const FGeometry&, const FCharacterEvent& Event) override
    {
        if (!Model.IsValid()) return FReply::Unhandled();
        const TCHAR Ch = Event.GetCharacter();
        if (Ch >= 32 && Ch <= 126 && Model->AppendAscii(static_cast<char>(Ch))) return FReply::Handled();
        return FReply::Unhandled();
    }
private:
    TSharedPtr<FState> Model;
};

inline TSharedRef<SWidget> CreateMonitor(const TSharedRef<FState>& Model)
{
    return SNew(SMonitor).Model(Model);
}
}
