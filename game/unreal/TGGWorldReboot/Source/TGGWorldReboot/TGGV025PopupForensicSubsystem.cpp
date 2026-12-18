#include "TGGV025PopupForensicSubsystem.h"

#include "Engine/World.h"
#include "Misc/FileHelper.h"

#if PLATFORM_WINDOWS
#include "Windows/AllowWindowsPlatformTypes.h"
#include <Windows.h>
#include <TlHelp32.h>
#include "Windows/HideWindowsPlatformTypes.h"
#endif

namespace
{
#if PLATFORM_WINDOWS
    struct FTGGUnicodeString
    {
        USHORT Length;
        USHORT MaximumLength;
        PWSTR Buffer;
    };

    using FTGGNtQueryInformationProcess = LONG (NTAPI*)(
        HANDLE,
        ULONG,
        PVOID,
        ULONG,
        PULONG);

    FString Clean(const FString& In)
    {
        return In.Replace(TEXT("\r"), TEXT(" ")).Replace(TEXT("\n"), TEXT(" "));
    }

    FString ReadCommandLine(HANDLE Process)
    {
        HMODULE Ntdll = ::GetModuleHandleW(L"ntdll.dll");
        if (!Ntdll)
        {
            return TEXT("NTDLL_MISSING");
        }

        auto Query = reinterpret_cast<FTGGNtQueryInformationProcess>(
            ::GetProcAddress(Ntdll, "NtQueryInformationProcess"));

        if (!Query)
        {
            return TEXT("NTQUERY_MISSING");
        }

        ULONG Needed = 0;
        Query(Process, 60u, nullptr, 0u, &Needed);

        if (Needed == 0u || Needed > (1024u * 1024u))
        {
            return TEXT("CMDLINE_UNAVAILABLE");
        }

        TArray<uint8> Buffer;
        Buffer.SetNumZeroed(static_cast<int32>(Needed + 2u));

        const LONG Status = Query(
            Process,
            60u,
            Buffer.GetData(),
            Needed,
            &Needed);

        if (Status < 0)
        {
            return FString::Printf(TEXT("CMDLINE_NTSTATUS_%ld"), Status);
        }

        const FTGGUnicodeString* Unicode =
            reinterpret_cast<const FTGGUnicodeString*>(Buffer.GetData());

        if (!Unicode->Buffer || Unicode->Length == 0u)
        {
            return TEXT("CMDLINE_EMPTY");
        }

        return FString(
            static_cast<int32>(Unicode->Length / sizeof(wchar_t)),
            Unicode->Buffer);
    }

    FString ReadImage(DWORD Pid)
    {
        HANDLE Process = ::OpenProcess(
            PROCESS_QUERY_LIMITED_INFORMATION,
            0,
            Pid);

        if (!Process)
        {
            return FString::Printf(
                TEXT("IMAGE_OPEN_FAILED_%lu"),
                ::GetLastError());
        }

        wchar_t Buffer[32768] = {};
        DWORD Size = UE_ARRAY_COUNT(Buffer);
        FString Result = TEXT("IMAGE_QUERY_FAILED");

        if (::QueryFullProcessImageNameW(
            Process,
            0u,
            Buffer,
            &Size))
        {
            Result = FString(Buffer);
        }

        ::CloseHandle(Process);
        return Result;
    }

    FString ReadCommandLineForPid(DWORD Pid)
    {
        HANDLE Process = ::OpenProcess(
            PROCESS_QUERY_LIMITED_INFORMATION | PROCESS_VM_READ,
            0,
            Pid);

        if (!Process)
        {
            return FString::Printf(
                TEXT("CMD_OPEN_FAILED_%lu"),
                ::GetLastError());
        }

        const FString Result = ReadCommandLine(Process);
        ::CloseHandle(Process);
        return Result;
    }

    FString MakeProcessKey(DWORD Pid)
    {
        HANDLE Process = ::OpenProcess(
            PROCESS_QUERY_LIMITED_INFORMATION,
            0,
            Pid);

        if (!Process)
        {
            return FString::Printf(TEXT("%lu-UNKNOWN"), Pid);
        }

        FILETIME Creation = {};
        FILETIME ExitTime = {};
        FILETIME Kernel = {};
        FILETIME User = {};
        FString Result = FString::Printf(TEXT("%lu-UNKNOWN"), Pid);

        if (::GetProcessTimes(
            Process,
            &Creation,
            &ExitTime,
            &Kernel,
            &User))
        {
            ULARGE_INTEGER U = {};
            U.LowPart = Creation.dwLowDateTime;
            U.HighPart = Creation.dwHighDateTime;

            Result = FString::Printf(
                TEXT("%lu-%llu"),
                Pid,
                static_cast<unsigned long long>(U.QuadPart));
        }

        ::CloseHandle(Process);
        return Result;
    }

    bool IsPowerShellExe(const FString& Exe)
    {
        return
            Exe.Equals(TEXT("powershell.exe"), ESearchCase::IgnoreCase) ||
            Exe.Equals(TEXT("pwsh.exe"), ESearchCase::IgnoreCase);
    }

    struct FTGGWindowScan
    {
        TArray<FString> Records;
    };

    BOOL CALLBACK CollectRelevantWindows(HWND Hwnd, LPARAM Param)
    {
        FTGGWindowScan* Scan =
            reinterpret_cast<FTGGWindowScan*>(Param);

        if (!Scan || !Hwnd)
        {
            return 1;
        }

        wchar_t TitleBuffer[1024] = {};
        const int32 Len =
            ::GetWindowTextW(Hwnd, TitleBuffer, UE_ARRAY_COUNT(TitleBuffer));

        if (Len <= 0)
        {
            return 1;
        }

        const FString Title(TitleBuffer);

        const bool bRelevant =
            Title.Contains(TEXT("Windows PowerShell"), ESearchCase::IgnoreCase) ||
            Title.Contains(TEXT("Windows Security"), ESearchCase::IgnoreCase) ||
            Title.Contains(TEXT("Firewall"), ESearchCase::IgnoreCase) ||
            Title.Contains(TEXT("8766"), ESearchCase::IgnoreCase) ||
            (
                Title.Contains(TEXT("TGG"), ESearchCase::IgnoreCase) &&
                Title.Contains(TEXT("OFFLINE"), ESearchCase::IgnoreCase)
            );

        if (!bRelevant)
        {
            return 1;
        }

        DWORD Pid = 0;
        ::GetWindowThreadProcessId(Hwnd, &Pid);

        wchar_t ClassBuffer[256] = {};
        ::GetClassNameW(Hwnd, ClassBuffer, UE_ARRAY_COUNT(ClassBuffer));

        Scan->Records.Add(FString::Printf(
            TEXT("%llu|%lu|%s|%s|%s|%s|%s"),
            static_cast<unsigned long long>(
                reinterpret_cast<UPTRINT>(Hwnd)),
            Pid,
            *Clean(Title),
            ClassBuffer,
            *Clean(ReadImage(Pid)),
            *Clean(ReadCommandLineForPid(Pid)),
            ::IsWindowVisible(Hwnd) ? TEXT("true") : TEXT("false")));

        return 1;
    }
#endif
}

void UTGGV025PopupForensicSubsystem::OnWorldBeginPlay(UWorld& InWorld)
{
    Super::OnWorldBeginPlay(InWorld);

    if (!InWorld.IsGameWorld())
    {
        return;
    }

    InWorld.GetTimerManager().SetTimer(
        SampleTimer,
        this,
        &UTGGV025PopupForensicSubsystem::Sample,
        0.25f,
        true,
        1.0f);
}

void UTGGV025PopupForensicSubsystem::Sample()
{
#if PLATFORM_WINDOWS
    ++SampleCount;

    int32 ConcurrentPowerShell = 0;
    HANDLE Snapshot =
        ::CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0u);

    if (Snapshot != INVALID_HANDLE_VALUE)
    {
        PROCESSENTRY32W Entry = {};
        Entry.dwSize = sizeof(PROCESSENTRY32W);

        if (::Process32FirstW(Snapshot, &Entry))
        {
            do
            {
                const FString ExeName(Entry.szExeFile);

                if (!IsPowerShellExe(ExeName))
                {
                    continue;
                }

                ++ConcurrentPowerShell;

                const DWORD Pid = Entry.th32ProcessID;
                const DWORD ParentPid = Entry.th32ParentProcessID;
                const FString Key = MakeProcessKey(Pid);

                if (!SeenProcessKeys.Contains(Key))
                {
                    SeenProcessKeys.Add(Key);

                    if (ExeName.Equals(
                        TEXT("powershell.exe"),
                        ESearchCase::IgnoreCase))
                    {
                        ++UniquePowerShellCount;
                    }
                    else
                    {
                        ++UniquePwshCount;
                    }

                    ProcessEvidence += FString::Printf(
                        TEXT("Process_%03d_Key=%s\n")
                        TEXT("Process_%03d_PID=%lu\n")
                        TEXT("Process_%03d_Exe=%s\n")
                        TEXT("Process_%03d_Image=%s\n")
                        TEXT("Process_%03d_CommandLine=%s\n")
                        TEXT("Process_%03d_ParentPID=%lu\n")
                        TEXT("Process_%03d_ParentImage=%s\n")
                        TEXT("Process_%03d_ParentCommandLine=%s\n")
                        TEXT("Process_%03d_Sample=%d\n"),
                        SeenProcessKeys.Num(),
                        *Key,
                        SeenProcessKeys.Num(),
                        Pid,
                        SeenProcessKeys.Num(),
                        *Clean(ExeName),
                        SeenProcessKeys.Num(),
                        *Clean(ReadImage(Pid)),
                        SeenProcessKeys.Num(),
                        *Clean(ReadCommandLineForPid(Pid)),
                        SeenProcessKeys.Num(),
                        ParentPid,
                        SeenProcessKeys.Num(),
                        *Clean(ReadImage(ParentPid)),
                        SeenProcessKeys.Num(),
                        *Clean(ReadCommandLineForPid(ParentPid)),
                        SeenProcessKeys.Num(),
                        SampleCount);
                }
            }
            while (::Process32NextW(Snapshot, &Entry));
        }

        ::CloseHandle(Snapshot);
    }

    PeakConcurrentPowerShell =
        FMath::Max(PeakConcurrentPowerShell, ConcurrentPowerShell);

    FTGGWindowScan WindowScan;
    ::EnumWindows(
        CollectRelevantWindows,
        reinterpret_cast<LPARAM>(&WindowScan));

    for (const FString& Record : WindowScan.Records)
    {
        const FString WindowKey = Record.Left(Record.Find(TEXT("|")));

        if (!SeenWindowKeys.Contains(WindowKey))
        {
            SeenWindowKeys.Add(WindowKey);
            WindowEvidence += FString::Printf(
                TEXT("Window_%03d=%s\n"),
                SeenWindowKeys.Num(),
                *Record);
        }
    }

    // 180 samples x 0.25 sec = 45 seconds.
    if (SampleCount >= 180)
    {
        if (UWorld* World = GetWorld())
        {
            World->GetTimerManager().ClearTimer(SampleTimer);
        }

        Finalize();
    }
#else
    Finalize();
#endif
}

void UTGGV025PopupForensicSubsystem::Finalize()
{
    const FString ReceiptPath =
        TEXT("C:/Users/mjaco/.tgg_master_final/betalab/candidates/R11_UNREAL_SOURCE_REPAIR/Config/TGG_V025_POWERSHELL_FIREWALL_FORENSIC_RECEIPT.ini");

#if PLATFORM_WINDOWS
    const FString Receipt = FString::Printf(
        TEXT("[TGGWorldV025PowerShellFirewallForensic]\n")
        TEXT("Schema=TGG_WORLD_V025_POWERSHELL_FIREWALL_FORENSIC_V1\n")
        TEXT("ReadOnly=true\n")
        TEXT("InspectProcesses=false\n")
        TEXT("PowerShellSpawnedByProbe=false\n")
        TEXT("SampleIntervalSeconds=0.25\n")
        TEXT("SampleCount=%d\n")
        TEXT("DurationSeconds=45\n")
        TEXT("UniquePowerShellExeCount=%d\n")
        TEXT("UniquePwshExeCount=%d\n")
        TEXT("TotalUniqueShellCount=%d\n")
        TEXT("PeakConcurrentPowerShell=%d\n")
        TEXT("RelevantWindowCount=%d\n")
        TEXT("%s")
        TEXT("%s"),
        SampleCount,
        UniquePowerShellCount,
        UniquePwshCount,
        UniquePowerShellCount + UniquePwshCount,
        PeakConcurrentPowerShell,
        SeenWindowKeys.Num(),
        *ProcessEvidence,
        *WindowEvidence);

    FFileHelper::SaveStringToFile(
        Receipt,
        *ReceiptPath,
        FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM);
#else
    FFileHelper::SaveStringToFile(
        TEXT("[TGGWorldV025PowerShellFirewallForensic]\nUnsupportedPlatform=true\n"),
        *ReceiptPath,
        FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM);
#endif
}
