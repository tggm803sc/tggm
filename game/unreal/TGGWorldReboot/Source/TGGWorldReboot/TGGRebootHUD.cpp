#include "TGGRebootHUD.h"
#include "Engine/Canvas.h"
#include "Engine/Engine.h"
#include "TGGRebootGameMode.h"

void ATGGRebootHUD::DrawHUD()
{
    Super::DrawHUD();
    if (!Canvas) return;

    const FLinearColor Night(0.009f, 0.013f, 0.024f, 0.91f);
    const FLinearColor Gold(0.98f, 0.73f, 0.13f, 1.f);
    const FLinearColor Lime(0.74f, 1.f, 0.02f, 1.f);
    const FLinearColor White(0.94f, 0.95f, 0.96f, 1.f);
    const FLinearColor Mute(0.58f, 0.66f, 0.70f, 1.f);

    const float X = 22.f;
    const float Y = 20.f;
    DrawRect(Night, X, Y, 480.f, 158.f);
    DrawRect(Gold, X, Y, 480.f, 3.f);
    DrawRect(Gold, X, Y, 4.f, 158.f);
    DrawText(TEXT("TGG  /  WORLD"), Gold, X + 20.f, Y + 12.f,
        GEngine ? GEngine->GetLargeFont() : nullptr, 1.17f, false);
    DrawText(TEXT("CITY REBOOT   -   TRU GO GETTA"), Mute, X + 22.f, Y + 48.f,
        GEngine ? GEngine->GetSmallFont() : nullptr, 0.97f, false);

    int32 Cores = 0, Cash = 0, XP = 0;
    bool bMission = false, bCampaign = false;
    if (const ATGGRebootGameMode* GM = GetWorld() ? GetWorld()->GetAuthGameMode<ATGGRebootGameMode>() : nullptr)
    {
        Cores = GM->GetCoreCount();
        Cash = GM->GetCash();
        XP = GM->GetXP();
        bMission = GM->IsMissionComplete();
        bCampaign = GM->IsCampaignComplete();
    }

    const FString Mission = bCampaign
        ? TEXT("WORLD COMPLETE  /  FINAL GATE")
        : bMission ? TEXT("GRID ONLINE  /  MISSION COMPLETE")
                   : FString::Printf(TEXT("ACTIVE MISSION  /  CORES %d OF 3"), Cores);
    DrawText(Mission, bMission ? Lime : White, X + 20.f, Y + 80.f,
        GEngine ? GEngine->GetMediumFont() : nullptr, 1.0f, false);
    DrawRect(FLinearColor(.13f,.15f,.15f,1.f), X+20.f, Y+111.f, 285.f, 5.f);
    DrawRect(Lime, X+20.f, Y+111.f, 285.f * FMath::Clamp(Cores/3.f,0.f,1.f), 5.f);
    DrawText(FString::Printf(TEXT("$%d CASH   |   %d XP"), Cash, XP),
        Gold, X + 20.f, Y + 128.f,
        GEngine ? GEngine->GetSmallFont() : nullptr, 1.0f, false);

    const float Bottom = Canvas->SizeY - 59.f;
    DrawRect(Night, 22.f, Bottom, 780.f, 39.f);
    DrawRect(Lime, 22.f, Bottom, 4.f, 39.f);
    DrawText(TEXT("WASD MOVE   /   SHIFT SPRINT   /   SPACE JUMP   /   F1 LOOK   /   F2 CURSOR   /   ESC EXIT"),
        White, 39.f, Bottom + 10.f,
        GEngine ? GEngine->GetSmallFont() : nullptr, .9f, false);

    DrawText(TEXT("+"), Lime,
        Canvas->SizeX*.5f-6.f, Canvas->SizeY*.5f-12.f,
        GEngine ? GEngine->GetMediumFont() : nullptr, 1.f, false);
}
