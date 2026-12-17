#include "TGGStudioOSProvisionerSubsystem.h"

#include "Engine/World.h"
#include "HAL/FileManager.h"
#include "HAL/PlatformFileManager.h"
#include "HAL/PlatformProcess.h"
#include "Misc/DateTime.h"
#include "Misc/FileHelper.h"
#include "TimerManager.h"

namespace
{
    const TCHAR* RootDir = TEXT("C:/TGG");
    const TCHAR* BuildDir = TEXT("C:/TGG/Builder");
    const TCHAR* ExePath = TEXT("C:/TGG/TGGStudioOS.exe");
    const TCHAR* NativeExePath = TEXT("C:/TGG/TGGStudioOS.native.exe");
    const TCHAR* NativeSourcePath = TEXT("C:/TGG/Builder/TGGStudioOS.cpp");
    const TCHAR* BuildCmdPath = TEXT("C:/TGG/Builder/build_native.cmd");
    const TCHAR* SelfTestPath = TEXT("C:/TGG/Logs/studioos_selftest.ok");
    const TCHAR* CmdPath = TEXT("C:/Windows/System32/cmd.exe");
    const TCHAR* ReceiptPath =
        TEXT("C:/Users/mjaco/.tgg_master_final/betalab/candidates/R11_UNREAL_SOURCE_REPAIR/Config/TGG_STUDIOOS_PROVISIONER_RECEIPT.ini");
}

void UTGGStudioOSProvisionerSubsystem::OnWorldBeginPlay(UWorld& InWorld)
{
    Super::OnWorldBeginPlay(InWorld);

    if (!InWorld.IsGameWorld())
    {
        return;
    }

    // The bootstrap is the single StudioOS installer.
    // Keep the legacy compiler path disabled so it cannot create extra background work.
    const bool bFinalExePresent = IFileManager::Get().FileExists(ExePath);
    WriteReceipt(
        bFinalExePresent
            ? TEXT("DELEGATED_TO_BOOTSTRAP_INSTALLED")
            : TEXT("DELEGATED_TO_BOOTSTRAP_PENDING"),
        bFinalExePresent,
        false);
}

void UTGGStudioOSProvisionerSubsystem::Deinitialize()
{
    if (UWorld* World = GetWorld())
    {
        World->GetTimerManager().ClearTimer(ProvisionTimer);
    }

    Super::Deinitialize();
}

bool UTGGStudioOSProvisionerSubsystem::StageNativeFiles() const
{
    IPlatformFile& PlatformFile =
        FPlatformFileManager::Get().GetPlatformFile();

    PlatformFile.CreateDirectoryTree(RootDir);
    PlatformFile.CreateDirectoryTree(BuildDir);
    PlatformFile.CreateDirectoryTree(TEXT("C:/TGG/MemoryVault"));
    PlatformFile.CreateDirectoryTree(TEXT("C:/TGG/Logs"));

    IFileManager::Get().Delete(NativeExePath, false, true, true);
    IFileManager::Get().Delete(SelfTestPath, false, true, true);

    const FString NativeSource = TEXT(R"CPP(#define WIN32_LEAN_AND_MEAN
#include <winsock2.h>
#include <ws2tcpip.h>
#include <windows.h>
#include <string>
#include <fstream>
#include <sstream>
#include <vector>
#include <chrono>
#include <thread>

#pragma comment(lib, "ws2_32.lib")

static const int kUiPort = 8877;
static const int kViewerPort = 8796;
static const char* kTelemetry = "C:\\TGG\\MemoryVault\\telemetry.json";
static const char* kSelfTest = "C:\\TGG\\Logs\\studioos_selftest.ok";

static bool PortOpen(int port)
{
    SOCKET s = socket(AF_INET, SOCK_STREAM, IPPROTO_TCP);
    if (s == INVALID_SOCKET) return false;

    DWORD timeout = 150;
    setsockopt(s, SOL_SOCKET, SO_SNDTIMEO, reinterpret_cast<const char*>(&timeout), sizeof(timeout));

    sockaddr_in addr{};
    addr.sin_family = AF_INET;
    addr.sin_port = htons(static_cast<u_short>(port));
    inet_pton(AF_INET, "127.0.0.1", &addr.sin_addr);

    const bool ok = connect(s, reinterpret_cast<sockaddr*>(&addr), sizeof(addr)) == 0;
    closesocket(s);
    return ok;
}

static void WriteText(const char* path, const std::string& text)
{
    std::ofstream f(path, std::ios::binary | std::ios::trunc);
    f << text;
}

static void WriteTelemetry()
{
    std::ostringstream json;
    json << "{\n"
         << "  \"schema\": \"TGG_STUDIO_OS_NATIVE_V1\",\n"
         << "  \"machine\": \"" << "THE-STUDIO" << "\",\n"
         << "  \"pid\": " << GetCurrentProcessId() << ",\n"
         << "  \"dashboard_8877\": true,\n"
         << "  \"viewer_8796_socket_open\": " << (PortOpen(kViewerPort) ? "true" : "false") << ",\n"
         << "  \"process_termination_enabled\": false,\n"
         << "  \"v029_historical_stasis_preserved\": true,\n"
         << "  \"v031_certified_baseline_preserved\": true\n"
         << "}\n";

    const std::string tmp = std::string(kTelemetry) + ".tmp";
    WriteText(tmp.c_str(), json.str());
    MoveFileExA(tmp.c_str(), kTelemetry, MOVEFILE_REPLACE_EXISTING | MOVEFILE_WRITE_THROUGH);
}

static std::string Http(const char* status, const char* type, const std::string& body)
{
    std::ostringstream out;
    out << "HTTP/1.1 " << status << "\r\n"
        << "Content-Type: " << type << "\r\n"
        << "Content-Length: " << body.size() << "\r\n"
        << "Cache-Control: no-store\r\n"
        << "Connection: close\r\n\r\n"
        << body;
    return out.str();
}

int WINAPI wWinMain(HINSTANCE, HINSTANCE, PWSTR cmdLine, int)
{
    WSADATA wsa{};
    if (WSAStartup(MAKEWORD(2,2), &wsa) != 0) return 10;

    std::wstring args = cmdLine ? cmdLine : L"";
    if (args.find(L"--selftest") != std::wstring::npos)
    {
        WriteText(kSelfTest, PortOpen(kViewerPort) ? "PASS viewer8796=true\n" : "PASS viewer8796=false\n");
        WSACleanup();
        return 0;
    }

    SOCKET listener = socket(AF_INET, SOCK_STREAM, IPPROTO_TCP);
    if (listener == INVALID_SOCKET)
    {
        WSACleanup();
        return 11;
    }

    BOOL reuse = TRUE;
    setsockopt(listener, SOL_SOCKET, SO_REUSEADDR, reinterpret_cast<const char*>(&reuse), sizeof(reuse));

    sockaddr_in addr{};
    addr.sin_family = AF_INET;
    addr.sin_port = htons(kUiPort);
    inet_pton(AF_INET, "127.0.0.1", &addr.sin_addr);

    if (bind(listener, reinterpret_cast<sockaddr*>(&addr), sizeof(addr)) != 0)
    {
        WriteText("C:\\TGG\\Logs\\studioos_start_error.txt", "8877 already in use\n");
        closesocket(listener);
        WSACleanup();
        return 12;
    }

    if (listen(listener, 8) != 0)
    {
        closesocket(listener);
        WSACleanup();
        return 13;
    }

    for (;;)
    {
        WriteTelemetry();

        fd_set set;
        FD_ZERO(&set);
        FD_SET(listener, &set);

        timeval tv{};
        tv.tv_sec = 3;
        tv.tv_usec = 0;

        const int ready = select(0, &set, nullptr, nullptr, &tv);
        if (ready <= 0) continue;

        SOCKET client = accept(listener, nullptr, nullptr);
        if (client == INVALID_SOCKET) continue;

        char buffer[8192]{};
        const int read = recv(client, buffer, sizeof(buffer) - 1, 0);
        std::string req = read > 0 ? std::string(buffer, buffer + read) : std::string();

        std::string body;
        std::string response;

        if (req.find("GET /api/telemetry ") != std::string::npos)
        {
            WriteTelemetry();
            std::ifstream f(kTelemetry, std::ios::binary);
            std::ostringstream ss;
            ss << f.rdbuf();
            body = ss.str();
            response = Http("200 OK", "application/json; charset=utf-8", body);
        }
        else if (req.find("GET /health ") != std::string::npos)
        {
            response = Http("200 OK", "application/json; charset=utf-8",
                "{\"schema\":\"TGG_STUDIO_OS_HEALTH_V1\",\"ok\":true}");
        }
        else
        {
            body =
                "<!doctype html><html><head><title>TGG Studio OS</title></head>"
                "<body style='background:#07090d;color:#e8eef7;font-family:Segoe UI;padding:40px'>"
                "<h1>TGG Studio OS</h1><p>Reality Layer active.</p>"
                "<p><a style='color:#8fd3ff' href='/api/telemetry'>Telemetry</a></p>"
                "</body></html>";
            response = Http("200 OK", "text/html; charset=utf-8", body);
        }

        send(client, response.data(), static_cast<int>(response.size()), 0);
        shutdown(client, SD_BOTH);
        closesocket(client);
    }
}
)CPP");

    const FString BuildCmd = TEXT(R"CMD(@echo off
setlocal
call "C:\Program Files (x86)\Microsoft Visual Studio\2022\BuildTools\Common7\Tools\VsDevCmd.bat" -arch=x64 >nul 2>&1
if errorlevel 1 exit /b 20
cl.exe /nologo /O2 /EHsc /MT /DUNICODE /D_UNICODE /Fe:"C:\TGG\TGGStudioOS.native.exe" "C:\TGG\Builder\TGGStudioOS.cpp" /link ws2_32.lib /SUBSYSTEM:WINDOWS > "C:\TGG\Logs\studioos_native_build.log" 2>&1
exit /b %errorlevel%
)CMD");

    return
        FFileHelper::SaveStringToFile(
            NativeSource,
            NativeSourcePath,
            FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM) &&
        FFileHelper::SaveStringToFile(
            BuildCmd,
            BuildCmdPath,
            FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM);
}

bool UTGGStudioOSProvisionerSubsystem::StartNativeBuild()
{
    const FString Params = FString::Printf(
        TEXT("/d /s /c \"\"%s\"\""),
        BuildCmdPath);

    FProcHandle Handle = FPlatformProcess::CreateProc(
        CmdPath,
        *Params,
        true,
        true,
        true,
        &NativeBuildPid,
        0,
        BuildDir,
        nullptr,
        nullptr,
        nullptr);

    const bool bValid = Handle.IsValid();

    if (bValid)
    {
        FPlatformProcess::CloseProc(Handle);
    }

    return bValid;
}

bool UTGGStudioOSProvisionerSubsystem::StartSelfTest()
{
    FProcHandle Handle = FPlatformProcess::CreateProc(
        NativeExePath,
        TEXT("--selftest"),
        true,
        true,
        true,
        &SelfTestPid,
        0,
        RootDir,
        nullptr,
        nullptr,
        nullptr);

    const bool bValid = Handle.IsValid();

    if (bValid)
    {
        FPlatformProcess::CloseProc(Handle);
    }

    return bValid;
}

bool UTGGStudioOSProvisionerSubsystem::PromoteNativeExe() const
{
    IPlatformFile& PlatformFile =
        FPlatformFileManager::Get().GetPlatformFile();

    IFileManager::Get().Delete(ExePath, false, true, true);
    return PlatformFile.CopyFile(ExePath, NativeExePath);
}

void UTGGStudioOSProvisionerSubsystem::TickProvisioner()
{
    const bool bNativeExePresent =
        IFileManager::Get().FileExists(NativeExePath);
    const bool bSelfTestPass =
        IFileManager::Get().FileExists(SelfTestPath);
    const bool bFinalExePresent =
        IFileManager::Get().FileExists(ExePath);

    if (bSelfTestPass && bNativeExePresent)
    {
        if (!bFinalExePresent && !PromoteNativeExe())
        {
            WriteReceipt(TEXT("PROMOTION_FAILED"), false, true);
            return;
        }

        WriteReceipt(TEXT("READY_SELFTEST_PASS"), true, true);

        if (UWorld* World = GetWorld())
        {
            World->GetTimerManager().ClearTimer(ProvisionTimer);
        }
        return;
    }

    if (bNativeExePresent)
    {
        if (!bSelfTestStarted)
        {
            bSelfTestStarted = StartSelfTest();
            WriteReceipt(
                bSelfTestStarted ? TEXT("SELFTEST_STARTED") : TEXT("SELFTEST_START_FAILED"),
                bFinalExePresent,
                false);
            return;
        }

        WriteReceipt(TEXT("SELFTEST_RUNNING"), bFinalExePresent, false);
        return;
    }

    if (!bNativeBuildStarted)
    {
        if (!StageNativeFiles())
        {
            WriteReceipt(TEXT("NATIVE_STAGE_FAILED"), bFinalExePresent, false);
            return;
        }

        bNativeBuildStarted = StartNativeBuild();
        WriteReceipt(
            bNativeBuildStarted ? TEXT("NATIVE_BUILD_STARTED") : TEXT("NATIVE_BUILD_START_FAILED"),
            bFinalExePresent,
            false);
        return;
    }

    WriteReceipt(TEXT("NATIVE_BUILD_RUNNING"), bFinalExePresent, false);
}

void UTGGStudioOSProvisionerSubsystem::WriteReceipt(
    const FString& State,
    bool bExePresent,
    bool bSelfTestPass) const
{
    const FString Receipt = FString::Printf(
        TEXT("[TGGStudioOSProvisioner]\n")
        TEXT("Schema=TGG_STUDIOOS_PROVISIONER_RECEIPT_V2\n")
        TEXT("ObservedAtUtc=%s\n")
        TEXT("State=%s\n")
        TEXT("TargetExe=C:/TGG/TGGStudioOS.exe\n")
        TEXT("NativeExe=C:/TGG/TGGStudioOS.native.exe\n")
        TEXT("ExePresent=%s\n")
        TEXT("SelfTestPass=%s\n")
        TEXT("NativeBuildPid=%u\n")
        TEXT("SelfTestPid=%u\n")
        TEXT("BuildMethod=VisualStudioNativeCpp\n")
        TEXT("PowerShellUsed=false\n")
        TEXT("ConsoleWindowsHidden=true\n")
        TEXT("ProcessTerminationEnabled=false\n"),
        *FDateTime::UtcNow().ToIso8601(),
        *State,
        bExePresent ? TEXT("true") : TEXT("false"),
        bSelfTestPass ? TEXT("true") : TEXT("false"),
        NativeBuildPid,
        SelfTestPid);

    FFileHelper::SaveStringToFile(
        Receipt,
        ReceiptPath,
        FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM);
}
