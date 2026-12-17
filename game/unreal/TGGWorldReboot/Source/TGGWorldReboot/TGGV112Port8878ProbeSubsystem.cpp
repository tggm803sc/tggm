#include "TGGV112Port8878ProbeSubsystem.h"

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
        TEXT("C:/Users/mjaco/.tgg_master_final/betalab/candidates/R11_UNREAL_SOURCE_REPAIR/Config/TGG_V112_PORT8878_PROBE.ini");
    constexpr uint32 HistoricalBaselinePid = 63848;
}

void UTGGV112Port8878ProbeSubsystem::OnWorldBeginPlay(UWorld& InWorld)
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
        &UTGGV112Port8878ProbeSubsystem::RunProbe,
        2.0f,
        false);
}

void UTGGV112Port8878ProbeSubsystem::RunProbe()
{
    bool bTcpConnected = false;
    bool bHttp200 = false;
    bool bJson = false;
    bool bSchema = false;
    int32 ResponseBytes = 0;
    FString Prefix;

    ISocketSubsystem* SocketSubsystem =
        ISocketSubsystem::Get(PLATFORM_SOCKETSUBSYSTEM);

    if (SocketSubsystem)
    {
        TSharedRef<FInternetAddr> Address =
            SocketSubsystem->CreateInternetAddr();

        bool bIpValid = false;
        Address->SetIp(TEXT("127.0.0.1"), bIpValid);
        Address->SetPort(8878);

        if (bIpValid)
        {
            FSocket* Socket = SocketSubsystem->CreateSocket(
                NAME_Stream,
                TEXT("TGGV112Port8878Probe"),
                false);

            if (Socket)
            {
                Socket->SetNonBlocking(false);
                bTcpConnected = Socket->Connect(*Address);

                if (bTcpConnected)
                {
                    const FString Request =
                        TEXT("GET /api/telemetry HTTP/1.1\r\n")
                        TEXT("Host: 127.0.0.1:8878\r\n")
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
                            ResponseBytes = BytesRead;

                            FString Response = UTF8_TO_TCHAR(
                                reinterpret_cast<const ANSICHAR*>(Buffer.GetData()));

                            bHttp200 =
                                Response.Contains(TEXT("HTTP/1.1 200")) ||
                                Response.Contains(TEXT("HTTP/1.0 200"));

                            bJson = Response.Contains(TEXT("application/json"));

                            bSchema =
                                Response.Contains(TEXT("TGG_STUDIO_OS_NATIVE_V1")) ||
                                Response.Contains(TEXT("TGG_STUDIO_OS"));

                            Prefix = Response.Left(500);
                            Prefix.ReplaceInline(TEXT("\r"), TEXT(" "));
                            Prefix.ReplaceInline(TEXT("\n"), TEXT(" "));
                        }
                    }
                }

                Socket->Close();
                SocketSubsystem->DestroySocket(Socket);
            }
        }
    }

    bool bPid63848Running = false;
    int32 TGGWorldCount = 0;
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
                if (Entry.th32ProcessID == HistoricalBaselinePid)
                {
                    bPid63848Running = true;
                }

                const bool bTGGWorld =
                    _wcsicmp(Entry.szExeFile, L"TGGWorld.exe") == 0 ||
                    _wcsicmp(Entry.szExeFile, L"TGGWorldReboot.exe") == 0;

                if (bTGGWorld)
                {
                    ++TGGWorldCount;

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

    const FString Receipt = FString::Printf(
        TEXT("[TGGV112Port8878Probe]\n")
        TEXT("Schema=TGG_V112_PORT8878_PROBE_V1\n")
        TEXT("ObservedAtUtc=%s\n")
        TEXT("Port8878TcpConnected=%s\n")
        TEXT("Port8878Http200=%s\n")
        TEXT("Port8878JsonContentType=%s\n")
        TEXT("Port8878StudioSchema=%s\n")
        TEXT("Port8878ResponseBytes=%d\n")
        TEXT("Port8878ResponsePrefix=%s\n")
        TEXT("HistoricalBaselinePid=%u\n")
        TEXT("Pid63848Running=%s\n")
        TEXT("TGGWorldProcessCount=%d\n")
        TEXT("TGGWorldPids=%s\n")
        TEXT("SingleOwnerPass=%s\n")
        TEXT("ProcessTerminationPerformed=false\n"),
        *FDateTime::UtcNow().ToIso8601(),
        bTcpConnected ? TEXT("true") : TEXT("false"),
        bHttp200 ? TEXT("true") : TEXT("false"),
        bJson ? TEXT("true") : TEXT("false"),
        bSchema ? TEXT("true") : TEXT("false"),
        ResponseBytes,
        *Prefix,
        HistoricalBaselinePid,
        bPid63848Running ? TEXT("true") : TEXT("false"),
        TGGWorldCount,
        *TGGWorldPids,
        TGGWorldCount <= 1 ? TEXT("true") : TEXT("false"));

    FFileHelper::SaveStringToFile(
        Receipt,
        ReceiptPath,
        FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM);
}
