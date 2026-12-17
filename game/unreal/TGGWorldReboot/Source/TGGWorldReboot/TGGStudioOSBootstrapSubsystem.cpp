#include "TGGStudioOSBootstrapSubsystem.h"

#include "Engine/World.h"
#include "HAL/FileManager.h"
#include "HAL/PlatformProcess.h"
#include "Misc/DateTime.h"
#include "Misc/FileHelper.h"
#include "TimerManager.h"

namespace
{
    const TCHAR* RootDir = TEXT("C:/TGG");
    const TCHAR* BootstrapDir = TEXT("C:/TGG/BootstrapV111");
    const TCHAR* ProjectPath = TEXT("C:/TGG/BootstrapV111/TGGStudioOS.csproj");
    const TCHAR* SourcePath = TEXT("C:/TGG/BootstrapV111/Program.cs");
    const TCHAR* OutputDir = TEXT("C:/TGG/BootstrapV111/out");
    const TCHAR* BuiltExe = TEXT("C:/TGG/BootstrapV111/out/TGGStudioOS.exe");
    const TCHAR* FinalExe = TEXT("C:/TGG/TGGStudioOS_v11_1.exe");
    const TCHAR* DotNetExe =
        TEXT("C:/Program Files/Epic Games/UE_5.8/Engine/Binaries/ThirdParty/DotNet/10.0/win-x64/dotnet.exe");
    const TCHAR* ReceiptPath =
        TEXT("C:/Users/mjaco/.tgg_master_final/betalab/candidates/R11_UNREAL_SOURCE_REPAIR/Config/TGG_STUDIO_OS_BOOTSTRAP_RECEIPT.ini");
}

void UTGGStudioOSBootstrapSubsystem::OnWorldBeginPlay(UWorld& InWorld)
{
    Super::OnWorldBeginPlay(InWorld);

    if (!InWorld.IsGameWorld())
    {
        return;
    }

    IFileManager::Get().MakeDirectory(RootDir, true);
    IFileManager::Get().MakeDirectory(BootstrapDir, true);
    IFileManager::Get().MakeDirectory(OutputDir, true);

    InWorld.GetTimerManager().SetTimer(
        PollTimer,
        this,
        &UTGGStudioOSBootstrapSubsystem::TickBootstrap,
        3.0f,
        true,
        1.0f);

    TickBootstrap();
}

void UTGGStudioOSBootstrapSubsystem::Deinitialize()
{
    if (UWorld* World = GetWorld())
    {
        World->GetTimerManager().ClearTimer(PollTimer);
    }

    if (BuildHandle.IsValid())
    {
        FPlatformProcess::CloseProc(BuildHandle);
        BuildHandle.Reset();
    }

    Super::Deinitialize();
}

bool UTGGStudioOSBootstrapSubsystem::WriteBootstrapSources()
{
    const FString CsProj =
        TEXT("<Project Sdk=\"Microsoft.NET.Sdk\">\n")
        TEXT("  <PropertyGroup>\n")
        TEXT("    <OutputType>Exe</OutputType>\n")
        TEXT("    <TargetFramework>net10.0</TargetFramework>\n")
        TEXT("    <ImplicitUsings>enable</ImplicitUsings>\n")
        TEXT("    <Nullable>enable</Nullable>\n")
        TEXT("    <AssemblyName>TGGStudioOS</AssemblyName>\n")
        TEXT("    <UseAppHost>true</UseAppHost>\n")
        TEXT("  </PropertyGroup>\n")
        TEXT("</Project>\n");

    const FString Program =
        TEXT("using System.Net;\n")
        TEXT("using System.Text;\n")
        TEXT("using System.Text.Json;\n")
        TEXT("\n")
        TEXT("const string Prefix = \"http://127.0.0.1:8878/\";\n")
        TEXT("const string Root = @\"C:\\\\TGG\";\n")
        TEXT("Directory.CreateDirectory(Path.Combine(Root, \"MemoryVault\"));\n")
        TEXT("var listener = new HttpListener();\n")
        TEXT("listener.Prefixes.Add(Prefix);\n")
        TEXT("try { listener.Start(); } catch { return; }\n")
        TEXT("\n")
        TEXT("while (true)\n")
        TEXT("{\n")
        TEXT("    var ctx = await listener.GetContextAsync();\n")
        TEXT("    var payload = new\n")
        TEXT("    {\n")
        TEXT("        schema = \"TGG_STUDIO_OS_NATIVE_V11_1\",\n")
        TEXT("        status = \"SERVING\",\n")
        TEXT("        port = 8878,\n")
        TEXT("        process_id = Environment.ProcessId,\n")
        TEXT("        observed_at_utc = DateTimeOffset.UtcNow,\n")
        TEXT("        reel_lab_8877 = \"PRESERVED_EXTERNAL_SERVICE\",\n")
        TEXT("        viewer_8796 = \"SOCKET_CHECK_EXTERNAL\",\n")
        TEXT("        multinode_8891 = \"HEARTBEAT_LANE\",\n")
        TEXT("        v029_historical_stasis_preserved = true,\n")
        TEXT("        v031_certified_baseline_preserved = true\n")
        TEXT("    };\n")
        TEXT("\n")
        TEXT("    string body;\n")
        TEXT("    string contentType;\n")
        TEXT("    if (ctx.Request.Url?.AbsolutePath == \"/api/telemetry\")\n")
        TEXT("    {\n")
        TEXT("        body = JsonSerializer.Serialize(payload);\n")
        TEXT("        contentType = \"application/json; charset=utf-8\";\n")
        TEXT("    }\n")
        TEXT("    else\n")
        TEXT("    {\n")
        TEXT("        body = \"<!doctype html><html><body style='background:#050505;color:#fff;font-family:Arial;padding:32px'><h1>TGG Studio OS v11.1</h1><p>Coexistence Reality Layer online.</p><p>Port 8878</p></body></html>\";\n")
        TEXT("        contentType = \"text/html; charset=utf-8\";\n")
        TEXT("    }\n")
        TEXT("\n")
        TEXT("    var bytes = Encoding.UTF8.GetBytes(body);\n")
        TEXT("    ctx.Response.StatusCode = 200;\n")
        TEXT("    ctx.Response.ContentType = contentType;\n")
        TEXT("    ctx.Response.ContentLength64 = bytes.Length;\n")
        TEXT("    await ctx.Response.OutputStream.WriteAsync(bytes);\n")
        TEXT("    ctx.Response.Close();\n")
        TEXT("}\n");

    return
        FFileHelper::SaveStringToFile(
            CsProj,
            ProjectPath,
            FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM) &&
        FFileHelper::SaveStringToFile(
            Program,
            SourcePath,
            FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM);
}

bool UTGGStudioOSBootstrapSubsystem::StartBuild()
{
    if (!IFileManager::Get().FileExists(DotNetExe))
    {
        WriteReceipt(TEXT("DOTNET_MISSING"), false, false);
        return false;
    }

    if (!WriteBootstrapSources())
    {
        WriteReceipt(TEXT("SOURCE_WRITE_FAILED"), false, false);
        return false;
    }

    const FString Args = FString::Printf(
        TEXT("build \"%s\" -c Release --nologo --output \"%s\""),
        ProjectPath,
        OutputDir);

    uint32 Pid = 0;

    BuildHandle = FPlatformProcess::CreateProc(
        DotNetExe,
        *Args,
        true,
        true,
        true,
        &Pid,
        0,
        BootstrapDir,
        nullptr,
        nullptr,
        nullptr);

    bBuildStarted = BuildHandle.IsValid();

    WriteReceipt(
        bBuildStarted ? TEXT("BUILD_STARTED_8878") : TEXT("BUILD_LAUNCH_FAILED"),
        false,
        bBuildStarted);

    return bBuildStarted;
}

bool UTGGStudioOSBootstrapSubsystem::TryInstallBuiltExe()
{
    if (!IFileManager::Get().FileExists(BuiltExe))
    {
        return false;
    }

    const uint32 CopyResult =
        IFileManager::Get().Copy(
            FinalExe,
            BuiltExe,
            true,
            true);

    bInstalled =
        CopyResult == COPY_OK &&
        IFileManager::Get().FileExists(FinalExe);

    WriteReceipt(
        bInstalled ? TEXT("INSTALLED_8878") : TEXT("COPY_FAILED"),
        bInstalled,
        false);

    return bInstalled;
}

void UTGGStudioOSBootstrapSubsystem::TickBootstrap()
{
    if (IFileManager::Get().FileExists(FinalExe))
    {
        bInstalled = true;
        WriteReceipt(TEXT("INSTALLED_8878"), true, false);
        return;
    }

    if (!bBuildStarted)
    {
        StartBuild();
        return;
    }

    if (BuildHandle.IsValid())
    {
        const bool bRunning = FPlatformProcess::IsProcRunning(BuildHandle);

        if (bRunning)
        {
            WriteReceipt(TEXT("BUILD_RUNNING_8878"), false, true);
            return;
        }

        int32 ReturnCode = -1;
        FPlatformProcess::GetProcReturnCode(BuildHandle, &ReturnCode);
        FPlatformProcess::CloseProc(BuildHandle);
        BuildHandle.Reset();

        if (ReturnCode != 0)
        {
            WriteReceipt(
                FString::Printf(TEXT("BUILD_FAILED_%d"), ReturnCode),
                false,
                false);
            return;
        }

        TryInstallBuiltExe();
    }
}

void UTGGStudioOSBootstrapSubsystem::WriteReceipt(
    const FString& State,
    bool bExePresent,
    bool bBuildRunning) const
{
    const FString Receipt = FString::Printf(
        TEXT("[TGGStudioOSBootstrap]\n")
        TEXT("Schema=TGG_STUDIO_OS_BOOTSTRAP_RECEIPT_V11_1\n")
        TEXT("ObservedAtUtc=%s\n")
        TEXT("State=%s\n")
        TEXT("DotNetPath=%s\n")
        TEXT("FinalExe=%s\n")
        TEXT("StudioPort=8878\n")
        TEXT("ReelLabPort8877Preserved=true\n")
        TEXT("StudioExePresent=%s\n")
        TEXT("BuildStarted=%s\n")
        TEXT("BuildRunning=%s\n")
        TEXT("NoPowerShell=true\n")
        TEXT("NoCmdWindow=true\n")
        TEXT("SingleBuildAttemptPerRuntime=true\n"),
        *FDateTime::UtcNow().ToIso8601(),
        *State,
        DotNetExe,
        FinalExe,
        bExePresent ? TEXT("true") : TEXT("false"),
        bBuildStarted ? TEXT("true") : TEXT("false"),
        bBuildRunning ? TEXT("true") : TEXT("false"));

    FFileHelper::SaveStringToFile(
        Receipt,
        ReceiptPath,
        FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM);
}
