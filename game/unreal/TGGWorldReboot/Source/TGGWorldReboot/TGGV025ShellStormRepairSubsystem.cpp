#include "TGGV025ShellStormRepairSubsystem.h"

#include "Engine/World.h"
#include "HAL/FileManager.h"
#include "Misc/FileHelper.h"

namespace
{
    bool BackupOnce(const FString& Path)
    {
        const FString Backup = Path + TEXT(".tgg_v025_backup");
        if (IFileManager::Get().FileExists(*Backup))
        {
            return true;
        }
        if (!IFileManager::Get().FileExists(*Path))
        {
            return false;
        }
        return IFileManager::Get().Copy(*Backup, *Path, true, true) == COPY_OK;
    }

    FString ExtractWorkstationHotspots(const FString& Text)
    {
        TArray<FString> Lines;
        Text.ParseIntoArrayLines(Lines, false);

        TSet<int32> Wanted;
        const TArray<FString> Needles = {
            TEXT("powershell"),
            TEXT("Get-CimInstance"),
            TEXT("MainWindowHandle"),
            TEXT("TGG_RAM_MANAGER"),
            TEXT("TGG_CONTROL_REFRESH"),
            TEXT("subprocess.run"),
            TEXT("subprocess.Popen"),
            TEXT("check_output"),
            TEXT("Get-Process -Id")
        };

        for (int32 I = 0; I < Lines.Num(); ++I)
        {
            bool bHit = false;
            for (const FString& Needle : Needles)
            {
                if (Lines[I].Contains(Needle, ESearchCase::IgnoreCase))
                {
                    bHit = true;
                    break;
                }
            }
            if (!bHit)
            {
                continue;
            }

            for (int32 J = FMath::Max(0, I - 5); J <= FMath::Min(Lines.Num() - 1, I + 5); ++J)
            {
                Wanted.Add(J);
            }
        }

        TArray<int32> Sorted = Wanted.Array();
        Sorted.Sort();

        FString Out =
            TEXT("[TGGWorkstationPowerShellExcerpt]\n")
            TEXT("Schema=TGG_WORKSTATION_POWERSHELL_EXCERPT_V1\n");

        for (const int32 I : Sorted)
        {
            Out += FString::Printf(
                TEXT("L%05d=%s\n"),
                I + 1,
                *Lines[I].Replace(TEXT("\r"), TEXT(" ")).Replace(TEXT("\n"), TEXT(" ")));
        }

        return Out;
    }
}

void UTGGV025ShellStormRepairSubsystem::OnWorldBeginPlay(UWorld& InWorld)
{
    Super::OnWorldBeginPlay(InWorld);

    if (!InWorld.IsGameWorld())
    {
        return;
    }

    InWorld.GetTimerManager().SetTimer(
        RepairTimer,
        this,
        &UTGGV025ShellStormRepairSubsystem::ApplyRepair,
        2.0f,
        false);
}

void UTGGV025ShellStormRepairSubsystem::ApplyRepair()
{
    const FString User = TEXT("C:/Users/mjaco");
    const FString AI = User + TEXT("/.tgg_master_final/ai_runtime");
    const FString Workstation = User + TEXT("/.tgg_master_final/workstation");
    const FString ReportPath =
        User + TEXT("/.tgg_master_final/betalab/candidates/R11_UNREAL_SOURCE_REPAIR/Config/TGG_V025_SHELL_STORM_REPAIR_RECEIPT.ini");

    const FString StackPath = AI + TEXT("/START_TGG_AI_STACK.cmd");
    const FString WorkstationPath = Workstation + TEXT("/tgg_workstation.py");
    const FString RDCBase = User + TEXT("/Downloads/TGG_RDC_Studio_Pack/TGG_RDC_Studio_Pack");
    const FString RDCCmd = RDCBase + TEXT("/START_TGG_RDC.cmd");
    const FString RDCPS = RDCBase + TEXT("/TGG_RDC_Start.ps1");

    FString Receipt =
        TEXT("[TGGV025ShellStormRepair]\n")
        TEXT("Schema=TGG_V025_SHELL_STORM_REPAIR_V1\n")
        TEXT("PowerShellSpawned=false\n")
        TEXT("InspectProcesses=false\n");

    FString StackOld;
    const bool bStackLoaded = FFileHelper::LoadFileToString(StackOld, *StackPath);
    const bool bStackBackup = bStackLoaded && BackupOnce(StackPath);

    const FString NewStack =
        TEXT("@echo off\r\n")
        TEXT("setlocal\r\n")
        TEXT("set ROOT=C:\\Users\\mjaco\\.tgg_master_final\r\n")
        TEXT("set HUB=%ROOT%\\workstation\r\n")
        TEXT("set AI=%ROOT%\\ai_runtime\r\n")
        TEXT("set PY=C:\\Users\\mjaco\\AppData\\Local\\Programs\\Python\\Python312\\python.exe\r\n")
        TEXT("set LLAMA=C:\\Users\\mjaco\\AppData\\Local\\Microsoft\\WinGet\\Packages\\ggml.llamacpp_Microsoft.Winget.Source_8wekyb3d8bbwe\\llama-server.exe\r\n")
        TEXT("set MODEL=%AI%\\models\\qwen2.5-0.5b-instruct-q4_0.gguf\r\n")
        TEXT("call \"%AI%\\START_TGG_CONTINUITY.cmd\"\r\n")
        TEXT("netstat -ano | findstr /R /C:\":11435 .*LISTENING\" >nul 2>&1 || start \"\" /b \"%LLAMA%\" -m \"%MODEL%\" --host 127.0.0.1 --port 11435 -ngl 99 -c 4096\r\n")
        TEXT("netstat -ano | findstr /R /C:\":8766 .*LISTENING\" >nul 2>&1 || start \"\" /b \"%PY%\" \"%HUB%\\tgg_workstation.py\"\r\n")
        TEXT("for /l %%i in (1,1,30) do (\r\n")
        TEXT("  \"%PY%\" -c \"import json,urllib.request,sys; d=json.load(urllib.request.urlopen('http://127.0.0.1:8766/api/status',timeout=2)); sys.exit(0 if (d.get('local_llm') or {}).get('online') else 1)\" >nul 2>&1\r\n")
        TEXT("  if not errorlevel 1 goto READY\r\n")
        TEXT("  timeout /t 1 /nobreak >nul\r\n")
        TEXT(")\r\n")
        TEXT("exit /b 1\r\n")
        TEXT(":READY\r\n")
        TEXT("exit /b 0\r\n");

    bool bStackWritten = false;
    if (bStackBackup)
    {
        bStackWritten = FFileHelper::SaveStringToFile(
            NewStack,
            *StackPath,
            FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM);
    }

    Receipt += FString::Printf(
        TEXT("AIStackLoaded=%s\n")
        TEXT("AIStackBackup=%s\n")
        TEXT("AIStackRewritten=%s\n"),
        bStackLoaded ? TEXT("true") : TEXT("false"),
        bStackBackup ? TEXT("true") : TEXT("false"),
        bStackWritten ? TEXT("true") : TEXT("false"));

    FString WorkstationText;
    if (FFileHelper::LoadFileToString(WorkstationText, *WorkstationPath))
    {
        const FString Excerpt = ExtractWorkstationHotspots(WorkstationText);
        const FString ExcerptPath =
            User + TEXT("/.tgg_master_final/betalab/candidates/R11_UNREAL_SOURCE_REPAIR/Config/TGG_V025_WORKSTATION_POWERSHELL_EXCERPT.ini");
        FFileHelper::SaveStringToFile(
            Excerpt,
            *ExcerptPath,
            FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM);
        Receipt += TEXT("WorkstationExcerptWritten=true\n");
    }
    else
    {
        Receipt += TEXT("WorkstationExcerptWritten=false\n");
    }

    int32 RDCQuarantined = 0;
    for (const FString& Path : {RDCCmd, RDCPS})
    {
        if (!IFileManager::Get().FileExists(*Path))
        {
            continue;
        }

        if (!BackupOnce(Path))
        {
            continue;
        }

        const FString Disabled = Path + TEXT(".disabled_v025");
        IFileManager::Get().Delete(*Disabled, false, true, true);

        if (IFileManager::Get().Move(*Disabled, *Path, true, true, false, true))
        {
            ++RDCQuarantined;
        }
    }

    Receipt += FString::Printf(
        TEXT("RDCQuarantinedCount=%d\n"),
        RDCQuarantined);

    FFileHelper::SaveStringToFile(
        Receipt,
        *ReportPath,
        FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM);
}
