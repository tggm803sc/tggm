#include "TGGV026AutomationSourceAuditSubsystem.h"

#include "Engine/World.h"
#include "Misc/FileHelper.h"

namespace
{
    bool IsInterestingLine(const FString& Line)
    {
        const FString L = Line.ToLower();
        return
            L.Contains(TEXT("powershell")) ||
            L.Contains(TEXT("subprocess")) ||
            L.Contains(TEXT("popen")) ||
            L.Contains(TEXT("create_no_window")) ||
            L.Contains(TEXT("creationflags")) ||
            L.Contains(TEXT("start-process")) ||
            L.Contains(TEXT("get-ciminstance")) ||
            L.Contains(TEXT("ram_manager")) ||
            L.Contains(TEXT("control_refresh")) ||
            L.Contains(TEXT("desktop-commander")) ||
            L.Contains(TEXT("tgg_rdc")) ||
            L.Contains(TEXT("auto_next")) ||
            L.Contains(TEXT("autopilot"));
    }

    FString AuditFile(const FString& Path, int32 FileIndex)
    {
        FString Content;
        if (!FFileHelper::LoadFileToString(Content, *Path))
        {
            return FString::Printf(
                TEXT("File_%02d_Path=%s\nFile_%02d_Read=false\n"),
                FileIndex, *Path, FileIndex);
        }

        TArray<FString> Lines;
        Content.ParseIntoArrayLines(Lines, false);

        FString Out = FString::Printf(
            TEXT("File_%02d_Path=%s\n")
            TEXT("File_%02d_Read=true\n")
            TEXT("File_%02d_LineCount=%d\n"),
            FileIndex, *Path,
            FileIndex,
            FileIndex, Lines.Num());

        int32 Match = 0;
        for (int32 I = 0; I < Lines.Num(); ++I)
        {
            if (!IsInterestingLine(Lines[I]))
            {
                continue;
            }

            ++Match;
            FString Clean = Lines[I];
            Clean.ReplaceInline(TEXT("\r"), TEXT(" "));
            Clean.ReplaceInline(TEXT("\n"), TEXT(" "));

            Out += FString::Printf(
                TEXT("File_%02d_Match_%03d_Line=%d|%s\n"),
                FileIndex,
                Match,
                I + 1,
                *Clean);

            if (Match >= 120)
            {
                break;
            }
        }

        Out += FString::Printf(
            TEXT("File_%02d_MatchCount=%d\n"),
            FileIndex,
            Match);

        return Out;
    }
}

void UTGGV026AutomationSourceAuditSubsystem::OnWorldBeginPlay(UWorld& InWorld)
{
    Super::OnWorldBeginPlay(InWorld);

    if (!InWorld.IsGameWorld())
    {
        return;
    }

    InWorld.GetTimerManager().SetTimer(
        AuditTimer,
        this,
        &UTGGV026AutomationSourceAuditSubsystem::RunAudit,
        1.5f,
        false);
}

void UTGGV026AutomationSourceAuditSubsystem::RunAudit()
{
    const FString ReceiptPath =
        TEXT("C:/Users/mjaco/.tgg_master_final/betalab/candidates/R11_UNREAL_SOURCE_REPAIR/Config/TGG_V026_AUTOMATION_SOURCE_AUDIT.ini");

    const TArray<FString> Paths =
    {
        TEXT("C:/Users/mjaco/AppData/Local/TGG/LiveBridge/tgg_reconnect_runner.py"),
        TEXT("C:/Users/mjaco/.tgg_master_final/workstation/tgg_workstation.py"),
        TEXT("C:/Users/mjaco/.tgg_master_final/workstation/TGG_NEO_AUTO_NEXT_V139.py"),
        TEXT("C:/Users/mjaco/.tgg_master_final/workstation/TGG_NEO_AUTOPILOT.ps1"),
        TEXT("C:/Users/mjaco/.tgg_master_final/ai_runtime/TGG_RAM_MANAGER.ps1"),
        TEXT("C:/Users/mjaco/.tgg_master_final/ai_runtime/TGG_CONTROL_REFRESH.ps1"),
        TEXT("C:/Users/mjaco/Downloads/TGG_RDC_Studio_Pack/TGG_RDC_Studio_Pack/TGG_RDC_Start.ps1"),
        TEXT("C:/Users/mjaco/Downloads/TGG_RDC_Studio_Pack/TGG_RDC_Studio_Pack/START_TGG_RDC.cmd")
    };

    FString Receipt =
        TEXT("[TGGWorldV026AutomationSourceAudit]\n")
        TEXT("Schema=TGG_WORLD_V026_AUTOMATION_SOURCE_AUDIT_V1\n")
        TEXT("ReadOnly=true\n")
        TEXT("InspectProcesses=false\n")
        TEXT("PowerShellSpawned=false\n");

    for (int32 I = 0; I < Paths.Num(); ++I)
    {
        Receipt += AuditFile(Paths[I], I + 1);
    }

    FFileHelper::SaveStringToFile(
        Receipt,
        *ReceiptPath,
        FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM);
}
