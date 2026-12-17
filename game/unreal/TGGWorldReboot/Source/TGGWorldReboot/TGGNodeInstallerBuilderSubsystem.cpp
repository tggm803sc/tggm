#include "TGGNodeInstallerBuilderSubsystem.h"

#include "Engine/World.h"
#include "HAL/FileManager.h"
#include "HAL/PlatformProcess.h"
#include "Misc/DateTime.h"
#include "Misc/FileHelper.h"
#include "TimerManager.h"

namespace
{
    const TCHAR* Root = TEXT("C:/TGG/NodeInstallers");
    const TCHAR* LaptopRoot = TEXT("C:/TGG/NodeInstallers/LaptopDeck");
    const TCHAR* C9Root = TEXT("C:/TGG/NodeInstallers/C9");
    const TCHAR* LaptopProject = TEXT("C:/TGG/NodeInstallers/LaptopDeck/TGGLaptopDeckAgent.csproj");
    const TCHAR* C9Project = TEXT("C:/TGG/NodeInstallers/C9/TGGC9Agent.csproj");
    const TCHAR* LaptopOut = TEXT("C:/TGG/NodeInstallers/LaptopDeck/out");
    const TCHAR* C9Out = TEXT("C:/TGG/NodeInstallers/C9/out");
    const TCHAR* DotNetExe = TEXT("C:/Program Files/Epic Games/UE_5.8/Engine/Binaries/ThirdParty/DotNet/10.0/win-x64/dotnet.exe");
    const TCHAR* ReceiptPath = TEXT("C:/Users/mjaco/.tgg_master_final/betalab/candidates/R11_UNREAL_SOURCE_REPAIR/Config/TGG_NODE_INSTALLERS_RECEIPT.ini");
}

void UTGGNodeInstallerBuilderSubsystem::OnWorldBeginPlay(UWorld& InWorld)
{
    Super::OnWorldBeginPlay(InWorld);

    if (!InWorld.IsGameWorld())
    {
        return;
    }

    IFileManager::Get().MakeDirectory(Root, true);
    IFileManager::Get().MakeDirectory(LaptopRoot, true);
    IFileManager::Get().MakeDirectory(C9Root, true);
    IFileManager::Get().MakeDirectory(LaptopOut, true);
    IFileManager::Get().MakeDirectory(C9Out, true);

    InWorld.GetTimerManager().SetTimer(
        PollTimer,
        this,
        &UTGGNodeInstallerBuilderSubsystem::TickBuild,
        2.0f,
        true,
        1.0f);
}

void UTGGNodeInstallerBuilderSubsystem::Deinitialize()
{
    if (UWorld* World = GetWorld())
    {
        World->GetTimerManager().ClearTimer(PollTimer);
    }

    if (LaptopBuildHandle.IsValid())
    {
        FPlatformProcess::CloseProc(LaptopBuildHandle);
        LaptopBuildHandle.Reset();
    }

    if (C9BuildHandle.IsValid())
    {
        FPlatformProcess::CloseProc(C9BuildHandle);
        C9BuildHandle.Reset();
    }

    Super::Deinitialize();
}

bool UTGGNodeInstallerBuilderSubsystem::WriteSources()
{
    const FString SharedProjectPrefix =
        TEXT("<Project Sdk=\"Microsoft.NET.Sdk\">\n")
        TEXT("  <PropertyGroup>\n")
        TEXT("    <OutputType>WinExe</OutputType>\n")
        TEXT("    <TargetFramework>net10.0</TargetFramework>\n")
        TEXT("    <ImplicitUsings>enable</ImplicitUsings>\n")
        TEXT("    <Nullable>enable</Nullable>\n")
        TEXT("    <UseAppHost>true</UseAppHost>\n")
        TEXT("  </PropertyGroup>\n")
        TEXT("</Project>\n");

    const FString LaptopProgram =
        TEXT("using System.Net;\n")
        TEXT("using System.Net.Sockets;\n")
        TEXT("using System.Text;\n")
        TEXT("using System.Text.Json;\n")
        TEXT("using System.Threading;\n")
        TEXT("const string Node = \"laptop-deck\";\n")
        TEXT("const string Role = \"DOWNSTREAM_CONTROL_DECK\";\n")
        TEXT("const bool Isolated = false;\n")
        TEXT("const int Port = 8891;\n")
        TEXT("using var mutex = new Mutex(true, \"Global\\\\TGG_NODE_laptop_deck\", out bool created);\n")
        TEXT("if (!created) return;\n")
        TEXT("using var udp = new UdpClient();\n")
        TEXT("udp.EnableBroadcast = true;\n")
        TEXT("var target = new IPEndPoint(IPAddress.Broadcast, Port);\n")
        TEXT("while (true) {\n")
        TEXT(" var payload = new { type=\"TGG_NODE_HEARTBEAT_V1\", node=Node, hostname=Environment.MachineName, role=Role, isolated=Isolated, agent_version=\"1.0\", sent_at_unix=DateTimeOffset.UtcNow.ToUnixTimeSeconds() };\n")
        TEXT(" var bytes = Encoding.UTF8.GetBytes(JsonSerializer.Serialize(payload));\n")
        TEXT(" udp.Send(bytes, bytes.Length, target);\n")
        TEXT(" Thread.Sleep(3000);\n")
        TEXT("}\n");

    const FString C9Program =
        TEXT("using System.Net;\n")
        TEXT("using System.Net.Sockets;\n")
        TEXT("using System.Text;\n")
        TEXT("using System.Text.Json;\n")
        TEXT("using System.Threading;\n")
        TEXT("const string Node = \"c9\";\n")
        TEXT("const string Role = \"ISOLATED_CREATIVE_NODE\";\n")
        TEXT("const bool Isolated = true;\n")
        TEXT("const int Port = 8891;\n")
        TEXT("using var mutex = new Mutex(true, \"Global\\\\TGG_NODE_c9\", out bool created);\n")
        TEXT("if (!created) return;\n")
        TEXT("using var udp = new UdpClient();\n")
        TEXT("udp.EnableBroadcast = true;\n")
        TEXT("var target = new IPEndPoint(IPAddress.Broadcast, Port);\n")
        TEXT("while (true) {\n")
        TEXT(" var payload = new { type=\"TGG_NODE_HEARTBEAT_V1\", node=Node, hostname=Environment.MachineName, role=Role, isolated=Isolated, agent_version=\"1.0\", sent_at_unix=DateTimeOffset.UtcNow.ToUnixTimeSeconds() };\n")
        TEXT(" var bytes = Encoding.UTF8.GetBytes(JsonSerializer.Serialize(payload));\n")
        TEXT(" udp.Send(bytes, bytes.Length, target);\n")
        TEXT(" Thread.Sleep(3000);\n")
        TEXT("}\n");

    const FString LaptopInstall =
        TEXT("@echo off\r\n")
        TEXT("setlocal\r\n")
        TEXT("set \"ROOT=%LOCALAPPDATA%\\TGG\\NodeAgent\"\r\n")
        TEXT("if not exist \"%ROOT%\" mkdir \"%ROOT%\"\r\n")
        TEXT("copy /Y \"%~dp0out\\TGGLaptopDeckAgent.exe\" \"%ROOT%\\TGGNodeAgent.exe\" >nul\r\n")
        TEXT("schtasks /Create /TN \"TGG Laptop Deck Heartbeat\" /TR \"\\\"%ROOT%\\TGGNodeAgent.exe\\\"\" /SC ONLOGON /RL LIMITED /F >nul 2>&1\r\n")
        TEXT("start \"\" /B \"%ROOT%\\TGGNodeAgent.exe\"\r\n")
        TEXT("exit /b 0\r\n");

    const FString C9Install =
        TEXT("@echo off\r\n")
        TEXT("setlocal\r\n")
        TEXT("set \"ROOT=%LOCALAPPDATA%\\TGG\\NodeAgent\"\r\n")
        TEXT("if not exist \"%ROOT%\" mkdir \"%ROOT%\"\r\n")
        TEXT("copy /Y \"%~dp0out\\TGGC9Agent.exe\" \"%ROOT%\\TGGNodeAgent.exe\" >nul\r\n")
        TEXT("schtasks /Create /TN \"TGG C9 Heartbeat\" /TR \"\\\"%ROOT%\\TGGNodeAgent.exe\\\"\" /SC ONLOGON /RL LIMITED /F >nul 2>&1\r\n")
        TEXT("start \"\" /B \"%ROOT%\\TGGNodeAgent.exe\"\r\n")
        TEXT("exit /b 0\r\n");

    const FString Readme =
        TEXT("TGG NODE INSTALLERS\r\n")
        TEXT("Heartbeat-only clients for UDP 8891.\r\n")
        TEXT("Laptop Deck has no remote command capability.\r\n")
        TEXT("C9 is hard-coded isolated=true and has no build/render mutation capability.\r\n")
        TEXT("Single-instance mutex prevents duplicate heartbeat processes.\r\n");

    return
        FFileHelper::SaveStringToFile(SharedProjectPrefix, LaptopProject, FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM) &&
        FFileHelper::SaveStringToFile(LaptopProgram, TEXT("C:/TGG/NodeInstallers/LaptopDeck/Program.cs"), FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM) &&
        FFileHelper::SaveStringToFile(LaptopInstall, TEXT("C:/TGG/NodeInstallers/LaptopDeck/INSTALL_LAPTOP_DECK.cmd"), FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM) &&
        FFileHelper::SaveStringToFile(SharedProjectPrefix, C9Project, FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM) &&
        FFileHelper::SaveStringToFile(C9Program, TEXT("C:/TGG/NodeInstallers/C9/Program.cs"), FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM) &&
        FFileHelper::SaveStringToFile(C9Install, TEXT("C:/TGG/NodeInstallers/C9/INSTALL_C9.cmd"), FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM) &&
        FFileHelper::SaveStringToFile(Readme, TEXT("C:/TGG/NodeInstallers/README.txt"), FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM);
}

bool UTGGNodeInstallerBuilderSubsystem::StartBuild(
    const FString& ProjectPath,
    const FString& OutputDir,
    FProcHandle& OutHandle)
{
    if (!IFileManager::Get().FileExists(DotNetExe))
    {
        return false;
    }

    const FString Args = FString::Printf(
        TEXT("build \"%s\" -c Release --nologo --output \"%s\""),
        *ProjectPath,
        *OutputDir);

    uint32 Pid = 0;
    OutHandle = FPlatformProcess::CreateProc(
        DotNetExe,
        *Args,
        true,
        true,
        true,
        &Pid,
        0,
        Root,
        nullptr,
        nullptr,
        nullptr);

    return OutHandle.IsValid();
}

void UTGGNodeInstallerBuilderSubsystem::TickBuild()
{
    if (!bSourcesWritten)
    {
        bSourcesWritten = WriteSources();
        WriteReceipt(bSourcesWritten ? TEXT("SOURCES_WRITTEN") : TEXT("SOURCE_WRITE_FAILED"));
        if (!bSourcesWritten) return;
    }

    if (!bLaptopBuildStarted)
    {
        bLaptopBuildStarted = StartBuild(LaptopProject, LaptopOut, LaptopBuildHandle);
        WriteReceipt(bLaptopBuildStarted ? TEXT("LAPTOP_BUILD_STARTED") : TEXT("LAPTOP_BUILD_FAILED_TO_START"));
        return;
    }

    if (!bLaptopDone && LaptopBuildHandle.IsValid())
    {
        if (FPlatformProcess::IsProcRunning(LaptopBuildHandle))
        {
            WriteReceipt(TEXT("LAPTOP_BUILD_RUNNING"));
            return;
        }

        int32 Code = -1;
        FPlatformProcess::GetProcReturnCode(LaptopBuildHandle, &Code);
        FPlatformProcess::CloseProc(LaptopBuildHandle);
        LaptopBuildHandle.Reset();
        bLaptopDone = Code == 0;
        WriteReceipt(bLaptopDone ? TEXT("LAPTOP_BUILD_PASS") : TEXT("LAPTOP_BUILD_FAIL"));
        if (!bLaptopDone) return;
    }

    if (!bC9BuildStarted)
    {
        bC9BuildStarted = StartBuild(C9Project, C9Out, C9BuildHandle);
        WriteReceipt(bC9BuildStarted ? TEXT("C9_BUILD_STARTED") : TEXT("C9_BUILD_FAILED_TO_START"));
        return;
    }

    if (!bC9Done && C9BuildHandle.IsValid())
    {
        if (FPlatformProcess::IsProcRunning(C9BuildHandle))
        {
            WriteReceipt(TEXT("C9_BUILD_RUNNING"));
            return;
        }

        int32 Code = -1;
        FPlatformProcess::GetProcReturnCode(C9BuildHandle, &Code);
        FPlatformProcess::CloseProc(C9BuildHandle);
        C9BuildHandle.Reset();
        bC9Done = Code == 0;
        WriteReceipt(bC9Done ? TEXT("C9_BUILD_PASS") : TEXT("C9_BUILD_FAIL"));
        if (!bC9Done) return;
    }

    if (bLaptopDone && bC9Done)
    {
        WriteReceipt(TEXT("COMPLETE"));
        if (UWorld* World = GetWorld())
        {
            World->GetTimerManager().ClearTimer(PollTimer);
        }
    }
}

void UTGGNodeInstallerBuilderSubsystem::WriteReceipt(const FString& State) const
{
    const bool bLaptopExe = IFileManager::Get().FileExists(
        TEXT("C:/TGG/NodeInstallers/LaptopDeck/out/TGGLaptopDeckAgent.exe"));
    const bool bC9Exe = IFileManager::Get().FileExists(
        TEXT("C:/TGG/NodeInstallers/C9/out/TGGC9Agent.exe"));

    const FString Receipt = FString::Printf(
        TEXT("[TGGNodeInstallers]\n")
        TEXT("Schema=TGG_NODE_INSTALLERS_RECEIPT_V1\n")
        TEXT("ObservedAtUtc=%s\n")
        TEXT("State=%s\n")
        TEXT("Root=C:/TGG/NodeInstallers\n")
        TEXT("LaptopDeckExePresent=%s\n")
        TEXT("C9ExePresent=%s\n")
        TEXT("HeartbeatPort=8891\n")
        TEXT("HeartbeatOnly=true\n")
        TEXT("RemoteCommandsBundled=false\n")
        TEXT("C9Isolated=true\n")
        TEXT("C9BuildMutationAllowed=false\n")
        TEXT("C9RenderMutationAllowed=false\n")
        TEXT("ManualCodingRequired=false\n"),
        *FDateTime::UtcNow().ToIso8601(),
        *State,
        bLaptopExe ? TEXT("true") : TEXT("false"),
        bC9Exe ? TEXT("true") : TEXT("false"));

    FFileHelper::SaveStringToFile(
        Receipt,
        ReceiptPath,
        FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM);
}
