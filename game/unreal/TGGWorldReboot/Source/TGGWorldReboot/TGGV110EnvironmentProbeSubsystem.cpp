#include "TGGV110EnvironmentProbeSubsystem.h"

#include "Engine/World.h"
#include "IPAddress.h"
#include "Misc/DateTime.h"
#include "Misc/FileHelper.h"
#include "SocketSubsystem.h"
#include "Sockets.h"
#include "TimerManager.h"

#if PLATFORM_WINDOWS
#include "Windows/AllowWindowsPlatformTypes.h"
#include <TlHelp32.h>
#include "Windows/HideWindowsPlatformTypes.h"
#endif

namespace
{
    const TCHAR* ReceiptPath =
        TEXT("C:/Users/mjaco/.tgg_master_final/betalab/candidates/R11_UNREAL_SOURCE_REPAIR/Config/TGG_V111_COEXISTENCE_PROBE.ini");

    struct FProbeResult
    {
        bool bConnected = false;
        bool bHttp200 = false;
        bool bJson = false;
        int32 Bytes = 0;
        FString Response;
    };

    FProbeResult ProbeHttpPort(int32 Port)
    {
        FProbeResult Result;
        ISocketSubsystem* SocketSubsystem =
            ISocketSubsystem::Get(PLATFORM_SOCKETSUBSYSTEM);

        if (!SocketSubsystem)
        {
            return Result;
        }

        TSharedRef<FInternetAddr> Address =
            SocketSubsystem->CreateInternetAddr();

        bool bIpValid = false;
        Address->SetIp(TEXT("127.0.0.1"), bIpValid);
        Address->SetPort(Port);

        if (!bIpValid)
        {
            return Result;
        }

        FSocket* Socket = SocketSubsystem->CreateSocket(
            NAME_Stream,
            TEXT("TGGV111CoexistenceProbe"),
            false);

        if (!Socket)
        {
            return Result;
        }

        Socket->SetNonBlocking(false);
        Result.bConnected = Socket->Connect(*Address);

        if (Result.bConnected)
        {
            const FString Request =
                TEXT("GET /api/telemetry HTTP/1.1\r\n")
                TEXT("Host: 127.0.0.1\r\n")
                TEXT("Connection: close\r\n\r\n");

            FTCHARToUTF8 Utf8Request(*Request);
            int32 BytesSent = 0;

            Socket->Send(
                reinterpret_cast<const uint8*>(Utf8Request.Get()),
                Utf8Request.Length(),
                BytesSent);

            if (Socket->Wait(
                    ESocketWaitConditions::WaitForRead,
                    FTimespan::FromMilliseconds(1000)))
            {
                TArray<uint8> Buffer;
                Buffer.SetNumZeroed(32769);

                int32 BytesRead = 0;
                if (Socket->Recv(
                        Buffer.GetData(),
                        32768,
                        BytesRead) &&
                    BytesRead > 0)
                {
                    Buffer[BytesRead] = 0;
                    Result.Bytes = BytesRead;
                    Result.Response = UTF8_TO_TCHAR(
                        reinterpret_cast<const ANSICHAR*>(Buffer.GetData()));

                    Result.bHttp200 =
                        Result.Response.Contains(TEXT("HTTP/1.1 200")) ||
                        Result.Response.Contains(TEXT("HTTP/1.0 200"));

                    Result.bJson =
                        Result.Response.Contains(TEXT("application/json"));
                }
            }
        }

        Socket->Close();
        SocketSubsystem->DestroySocket(Socket);
        return Result;
    }

    FString OneLinePrefix(const FString& Response)
    {
        FString Prefix = Response.Left(500);
        Prefix.ReplaceInline(TEXT("\r"), TEXT(" "));
        Prefix.ReplaceInline(TEXT("\n"), TEXT(" "));
        return Prefix;
    }
}

void UTGGV110EnvironmentProbeSubsystem::OnWorldBeginPlay(UWorld& InWorld)
{
    Super::OnWorldBeginPlay(InWorld);

    if (!InWorld.IsGameWorld())
    {
        return;
    }

    FTimerHandle Timer;
    InWorld.GetTimerManager().SetTimer(
        Timer,
        this,
        &UTGGV110EnvironmentProbeSubsystem::RunProbe,
        5.0f,
        true,
        2.0f);
}

void UTGGV110EnvironmentProbeSubsystem::RunProbe()
{
    const FProbeResult ReelLab = ProbeHttpPort(8877);
    const FProbeResult StudioOS = ProbeHttpPort(8878);

    const bool bReelLabIdentity =
        ReelLab.Response.Contains(TEXT("TGGReelLab/0.9.0"));

    const bool bStudioSchema =
        StudioOS.Response.Contains(TEXT("TGG_STUDIO_OS_NATIVE_V11_1"));

    const bool bStudioServing =
        StudioOS.Response.Contains(TEXT("status")) &&
        StudioOS.Response.Contains(TEXT("SERVING"));

    const bool bStudioPortMarker =
        StudioOS.Response.Contains(TEXT("port")) &&
        StudioOS.Response.Contains(TEXT("8878"));

    int32 TGGWorldProcessCount = 0;
    FString TGGWorldPids;

#if PLATFORM_WINDOWS
    HANDLE Snapshot = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0);

    if (Snapshot != INVALID_HANDLE_VALUE)
    {
        PROCESSENTRY32W Entry;
        FMemory::Memzero(Entry);
        Entry.dwSize = sizeof(Entry);

        if (Process32FirstW(Snapshot, &Entry))
        {
            do
            {
                const bool bTGGWorld =
                    _wcsicmp(Entry.szExeFile, L"TGGWorld.exe") == 0 ||
                    _wcsicmp(Entry.szExeFile, L"TGGWorldReboot.exe") == 0;

                if (bTGGWorld)
                {
                    ++TGGWorldProcessCount;

                    if (!TGGWorldPids.IsEmpty())
                    {
                        TGGWorldPids += TEXT(",");
                    }

                    TGGWorldPids += FString::Printf(
                        TEXT("%u"),
                        Entry.th32ProcessID);
                }
            }
            while (Process32NextW(Snapshot, &Entry));
        }

        CloseHandle(Snapshot);
    }
#endif

    const bool bPass =
        ReelLab.bConnected &&
        bReelLabIdentity &&
        StudioOS.bConnected &&
        StudioOS.bHttp200 &&
        StudioOS.bJson &&
        bStudioSchema &&
        bStudioServing &&
        bStudioPortMarker;

    const FString Receipt = FString::Printf(
        TEXT("[TGGV111CoexistenceProbe]\n")
        TEXT("Schema=TGG_V111_COEXISTENCE_PROBE_V2\n")
        TEXT("ObservedAtUtc=%s\n")
        TEXT("RecurringProbe=true\n")
        TEXT("ProbeIntervalSeconds=5\n")
        TEXT("OverallPortCoexistencePass=%s\n")
        TEXT("\n[Port8877]\n")
        TEXT("TcpConnected=%s\n")
        TEXT("IdentityTGGReelLab=%s\n")
        TEXT("ResponseBytes=%d\n")
        TEXT("ResponsePrefix=%s\n")
        TEXT("\n[Port8878]\n")
        TEXT("TcpConnected=%s\n")
        TEXT("Http200=%s\n")
        TEXT("JsonContentType=%s\n")
        TEXT("StudioSchemaV11_1=%s\n")
        TEXT("StatusServing=%s\n")
        TEXT("PortMarker8878=%s\n")
        TEXT("ResponseBytes=%d\n")
        TEXT("ResponsePrefix=%s\n")
        TEXT("\n[Runtime]\n")
        TEXT("TGGWorldProcessCount=%d\n")
        TEXT("TGGWorldPids=%s\n")
        TEXT("ProcessTerminationPerformed=false\n"),
        *FDateTime::UtcNow().ToIso8601(),
        bPass ? TEXT("true") : TEXT("false"),
        ReelLab.bConnected ? TEXT("true") : TEXT("false"),
        bReelLabIdentity ? TEXT("true") : TEXT("false"),
        ReelLab.Bytes,
        *OneLinePrefix(ReelLab.Response),
        StudioOS.bConnected ? TEXT("true") : TEXT("false"),
        StudioOS.bHttp200 ? TEXT("true") : TEXT("false"),
        StudioOS.bJson ? TEXT("true") : TEXT("false"),
        bStudioSchema ? TEXT("true") : TEXT("false"),
        bStudioServing ? TEXT("true") : TEXT("false"),
        bStudioPortMarker ? TEXT("true") : TEXT("false"),
        StudioOS.Bytes,
        *OneLinePrefix(StudioOS.Response),
        TGGWorldProcessCount,
        *TGGWorldPids);

    FFileHelper::SaveStringToFile(
        Receipt,
        ReceiptPath,
        FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM);
}
