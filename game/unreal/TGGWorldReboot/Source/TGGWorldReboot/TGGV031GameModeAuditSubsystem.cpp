#include "TGGV031GameModeAuditSubsystem.h"

#include "Engine/World.h"
#include "Misc/FileHelper.h"

void UTGGV031GameModeAuditSubsystem::OnWorldBeginPlay(UWorld& InWorld)
{
    Super::OnWorldBeginPlay(InWorld);

    if (!InWorld.IsGameWorld())
    {
        return;
    }

    const FString SourcePath =
        TEXT("C:/Users/mjaco/.tgg_master_final/betalab/candidates/R11_UNREAL_SOURCE_REPAIR/Source/TGGWorldReboot/TGGRebootGameMode.cpp");

    const FString ReceiptPath =
        TEXT("C:/Users/mjaco/.tgg_master_final/betalab/candidates/R11_UNREAL_SOURCE_REPAIR/Config/TGG_V031_GAMEMODE_AUDIT.ini");

    FString Source;
    const bool bLoaded = FFileHelper::LoadFileToString(Source, *SourcePath);

    FString Out =
        TEXT("[TGGWorldV031GameModeAudit]\n")
        TEXT("Schema=TGG_WORLD_V031_GAMEMODE_AUDIT_V1\n")
        TEXT("ReadOnly=true\n")
        TEXT("ProductionAssetMutation=false\n");

    Out += FString::Printf(TEXT("SourceLoaded=%s\n"), bLoaded ? TEXT("true") : TEXT("false"));

    if (bLoaded)
    {
        TArray<FString> Lines;
        Source.ParseIntoArrayLines(Lines, false);

        int32 MatchIndex = 0;
        for (int32 Index = 0; Index < Lines.Num(); ++Index)
        {
            const FString& Line = Lines[Index];

            const bool bMatch =
                Line.Contains(TEXT("RunAutomated"), ESearchCase::IgnoreCase) ||
                Line.Contains(TEXT("CommandLine"), ESearchCase::IgnoreCase) ||
                Line.Contains(TEXT("FParse"), ESearchCase::IgnoreCase) ||
                Line.Contains(TEXT("Mission"), ESearchCase::IgnoreCase) ||
                Line.Contains(TEXT("Completion"), ESearchCase::IgnoreCase) ||
                Line.Contains(TEXT("ColdRestart"), ESearchCase::IgnoreCase) ||
                Line.Contains(TEXT("TGGWorldRebootSlot"), ESearchCase::IgnoreCase) ||
                Line.Contains(TEXT("Receipt"), ESearchCase::IgnoreCase) ||
                Line.Contains(TEXT("VERIFY"), ESearchCase::IgnoreCase) ||
                Line.Contains(TEXT("SaveGameToSlot"), ESearchCase::IgnoreCase) ||
                Line.Contains(TEXT("LoadGameFromSlot"), ESearchCase::IgnoreCase);

            if (bMatch)
            {
                ++MatchIndex;
                FString SafeLine = Line;
                SafeLine.ReplaceInline(TEXT("\r"), TEXT(" "));
                SafeLine.ReplaceInline(TEXT("\n"), TEXT(" "));
                Out += FString::Printf(
                    TEXT("Match_%03d_Line=%d|%s\n"),
                    MatchIndex,
                    Index + 1,
                    *SafeLine);
            }
        }

        Out += FString::Printf(TEXT("MatchCount=%d\n"), MatchIndex);
        Out += FString::Printf(TEXT("SourceLineCount=%d\n"), Lines.Num());
    }

    FFileHelper::SaveStringToFile(
        Out,
        *ReceiptPath,
        FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM);
}
