#include "TGGV114InstallSubsystem.h"

#include "Engine/World.h"
#include "HAL/FileManager.h"
#include "IPAddress.h"
#include "Misc/DateTime.h"
#include "Misc/FileHelper.h"
#include "SocketSubsystem.h"
#include "Sockets.h"
#include "TimerManager.h"

namespace
{
    const TCHAR* FactoryRoot = TEXT("C:/TGG");
    const TCHAR* IntakeRoot =
        TEXT("C:/Users/mjaco/AppData/Local/TGG/StudioFileIntake");
    const TCHAR* LedgerPath =
        TEXT("C:/Users/mjaco/AppData/Local/TGG/StudioFileIntake/index.jsonl");
    const TCHAR* TelemetryPath =
        TEXT("C:/TGG/MemoryVault/telemetry.json");
    const TCHAR* ReceiptPath =
        TEXT("C:/Users/mjaco/.tgg_master_final/betalab/candidates/R11_UNREAL_SOURCE_REPAIR/Config/TGG_V114_INSTALL_RECEIPT.ini");
    const TCHAR* StudioExeV111 =
        TEXT("C:/TGG/TGGStudioOS_v11_1.exe");
    const TCHAR* StudioExeCanonical =
        TEXT("C:/TGG/TGGStudioOS.exe");
}

void UTGGV114InstallSubsystem::OnWorldBeginPlay(UWorld& InWorld)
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
        &UTGGV114InstallSubsystem::InstallV114,
        1.5f,
        false);
}

bool UTGGV114InstallSubsystem::IsTcpPortOpen(int32 Port) const
{
    ISocketSubsystem* SocketSubsystem =
        ISocketSubsystem::Get(PLATFORM_SOCKETSUBSYSTEM);

    if (!SocketSubsystem)
    {
        return false;
    }

    TSharedRef<FInternetAddr> Address =
        SocketSubsystem->CreateInternetAddr();

    bool bIpValid = false;
    Address->SetIp(TEXT("127.0.0.1"), bIpValid);
    Address->SetPort(Port);

    if (!bIpValid)
    {
        return false;
    }

    FSocket* Socket = SocketSubsystem->CreateSocket(
        NAME_Stream,
        TEXT("TGGV114InstallPortProbe"),
        false);

    if (!Socket)
    {
        return false;
    }

    Socket->SetNonBlocking(true);
    bool bConnected = Socket->Connect(*Address);

    if (!bConnected)
    {
        Socket->Wait(
            ESocketWaitConditions::WaitForWrite,
            FTimespan::FromMilliseconds(50.0));

        bConnected =
            Socket->GetConnectionState() == SCS_Connected;
    }

    Socket->Close();
    SocketSubsystem->DestroySocket(Socket);
    return bConnected;
}

bool UTGGV114InstallSubsystem::IsStudioEndpointHealthy() const
{
    ISocketSubsystem* SocketSubsystem =
        ISocketSubsystem::Get(PLATFORM_SOCKETSUBSYSTEM);

    if (!SocketSubsystem)
    {
        return false;
    }

    TSharedRef<FInternetAddr> Address =
        SocketSubsystem->CreateInternetAddr();

    bool bIpValid = false;
    Address->SetIp(TEXT("127.0.0.1"), bIpValid);
    Address->SetPort(8878);

    if (!bIpValid)
    {
        return false;
    }

    FSocket* Socket = SocketSubsystem->CreateSocket(
        NAME_Stream,
        TEXT("TGGV114InstallHttpProbe"),
        false);

    if (!Socket)
    {
        return false;
    }

    Socket->SetNonBlocking(true);
    bool bConnected = Socket->Connect(*Address);

    if (!bConnected)
    {
        Socket->Wait(
            ESocketWaitConditions::WaitForWrite,
            FTimespan::FromMilliseconds(50.0));

        bConnected =
            Socket->GetConnectionState() == SCS_Connected;
    }

    if (!bConnected)
    {
        Socket->Close();
        SocketSubsystem->DestroySocket(Socket);
        return false;
    }

    const FString Request =
        TEXT("GET /api/telemetry HTTP/1.1\r\n")
        TEXT("Host: 127.0.0.1:8878\r\n")
        TEXT("Connection: close\r\n\r\n");

    FTCHARToUTF8 Utf8Request(*Request);
    int32 BytesSent = 0;

    const bool bSent =
        Socket->Send(
            reinterpret_cast<const uint8*>(Utf8Request.Get()),
            Utf8Request.Length(),
            BytesSent) &&
        BytesSent > 0;

    if (!bSent)
    {
        Socket->Close();
        SocketSubsystem->DestroySocket(Socket);
        return false;
    }

    Socket->Wait(
        ESocketWaitConditions::WaitForRead,
        FTimespan::FromMilliseconds(300.0));

    TArray<uint8> Buffer;
    Buffer.SetNumZeroed(8193);

    int32 BytesRead = 0;
    const bool bRead =
        Socket->Recv(
            Buffer.GetData(),
            8192,
            BytesRead) &&
        BytesRead > 0;

    bool bHealthy = false;

    if (bRead)
    {
        Buffer[BytesRead] = 0;
        const FString Response = UTF8_TO_TCHAR(
            reinterpret_cast<const ANSICHAR*>(Buffer.GetData()));

        bHealthy =
            (Response.Contains(TEXT("HTTP/1.1 200")) ||
             Response.Contains(TEXT("HTTP/1.0 200"))) &&
            Response.Contains(TEXT("application/json")) &&
            Response.Contains(TEXT("TGG_STUDIO_OS_NATIVE_V11_1"));
    }

    Socket->Close();
    SocketSubsystem->DestroySocket(Socket);
    return bHealthy;
}

void UTGGV114InstallSubsystem::InstallV114()
{
    IFileManager& FM = IFileManager::Get();

    FM.MakeDirectory(FactoryRoot, true);
    FM.MakeDirectory(TEXT("C:/TGG/AIWorkers"), true);
    FM.MakeDirectory(TEXT("C:/TGG/MemoryVault"), true);
    FM.MakeDirectory(TEXT("C:/TGG/Projects"), true);
    FM.MakeDirectory(TEXT("C:/TGG/Viewer"), true);
    FM.MakeDirectory(TEXT("C:/TGG/Recovery"), true);
    FM.MakeDirectory(TEXT("C:/TGG/Logs"), true);
    FM.MakeDirectory(IntakeRoot, true);

    bool bLedgerCreated = false;

    if (!FM.FileExists(LedgerPath))
    {
        const FString LedgerLine = FString::Printf(
            TEXT("{\"timestamp\":\"%s\",\"name\":\"init.db\",\"status\":\"V11.4_INTERFACE_SEALED\"}\n"),
            *FDateTime::UtcNow().ToIso8601());

        bLedgerCreated = FFileHelper::SaveStringToFile(
            LedgerLine,
            LedgerPath,
            FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM);
    }

    const bool bStudioV111Present = FM.FileExists(StudioExeV111);
    const bool bStudioCanonicalPresent = FM.FileExists(StudioExeCanonical);
    const bool bStudioHealthy = IsStudioEndpointHealthy();
    const bool b8877Open = IsTcpPortOpen(8877);
    const bool b8796Open = IsTcpPortOpen(8796);
    const bool b8891Open = IsTcpPortOpen(8891);
    const bool b8188Open = IsTcpPortOpen(8188);
    const bool b8810Open = IsTcpPortOpen(8810);
    const bool b8766Open = IsTcpPortOpen(8766);
    const bool b8822Open = IsTcpPortOpen(8822);
    const bool b8830Open = IsTcpPortOpen(8830);

    const FString Telemetry = FString::Printf(
        TEXT("{\n")
        TEXT("  \"schema\": \"TGG_STUDIO_OS_V11_4_INSTALL_STATE\",\n")
        TEXT("  \"observed_at_utc\": \"%s\",\n")
        TEXT("  \"mission_state\": \"IDLE\",\n")
        TEXT("  \"viewer_status\": \"%s\",\n")
        TEXT("  \"ports\": {")
        TEXT("\"8877_reel_lab\": %s, ")
        TEXT("\"8878_studio_os\": %s, ")
        TEXT("\"8796_viewer\": %s, ")
        TEXT("\"8891_multinode\": %s, ")
        TEXT("\"8188\": %s, ")
        TEXT("\"8810\": %s, ")
        TEXT("\"8766\": %s, ")
        TEXT("\"8822\": %s, ")
        TEXT("\"8830\": %s},\n")
        TEXT("  \"system_blockers\": {\n")
        TEXT("    \"physical_exe_proven\": %s,\n")
        TEXT("    \"service_registered\": false,\n")
        TEXT("    \"dashboard_8878_connected\": %s,\n")
        TEXT("    \"video_renderer_configured\": false,\n")
        TEXT("    \"game_complete\": false\n")
        TEXT("  },\n")
        TEXT("  \"historical_baseline_pid\": 63848,\n")
        TEXT("  \"historical_baseline_pid_is_current\": false,\n")
        TEXT("  \"last_verified_studio_service_pid\": 72788,\n")
        TEXT("  \"canonical_exe_present\": %s,\n")
        TEXT("  \"versioned_exe_present\": %s\n")
        TEXT("}\n"),
        *FDateTime::UtcNow().ToIso8601(),
        b8796Open ? TEXT("ONLINE_SOCKET") : TEXT("OFFLINE"),
        b8877Open ? TEXT("true") : TEXT("false"),
        bStudioHealthy ? TEXT("true") : TEXT("false"),
        b8796Open ? TEXT("true") : TEXT("false"),
        b8891Open ? TEXT("true") : TEXT("false"),
        b8188Open ? TEXT("true") : TEXT("false"),
        b8810Open ? TEXT("true") : TEXT("false"),
        b8766Open ? TEXT("true") : TEXT("false"),
        b8822Open ? TEXT("true") : TEXT("false"),
        b8830Open ? TEXT("true") : TEXT("false"),
        (bStudioV111Present || bStudioCanonicalPresent) ? TEXT("true") : TEXT("false"),
        bStudioHealthy ? TEXT("true") : TEXT("false"),
        bStudioCanonicalPresent ? TEXT("true") : TEXT("false"),
        bStudioV111Present ? TEXT("true") : TEXT("false"));

    const bool bTelemetryWritten = FFileHelper::SaveStringToFile(
        Telemetry,
        TelemetryPath,
        FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM);

    const FString Receipt = FString::Printf(
        TEXT("[TGGV114Install]\n")
        TEXT("Schema=TGG_V114_INSTALL_RECEIPT_V1\n")
        TEXT("ObservedAtUtc=%s\n")
        TEXT("FactoryRoot=C:/TGG\n")
        TEXT("DirectoriesInstalled=true\n")
        TEXT("IntakeRootInstalled=true\n")
        TEXT("LedgerPresent=%s\n")
        TEXT("LedgerCreatedThisRun=%s\n")
        TEXT("TelemetryWritten=%s\n")
        TEXT("StudioExeCanonicalPresent=%s\n")
        TEXT("StudioExeV111Present=%s\n")
        TEXT("Studio8878Healthy=%s\n")
        TEXT("ReelLab8877Open=%s\n")
        TEXT("Viewer8796Open=%s\n")
        TEXT("MultiNode8891TcpOpen=%s\n")
        TEXT("Port8188Open=%s\n")
        TEXT("Port8810Open=%s\n")
        TEXT("Port8766Open=%s\n")
        TEXT("Port8822Open=%s\n")
        TEXT("Port8830Open=%s\n")
        TEXT("ServiceRegistered=false\n")
        TEXT("ServiceRegistrationClaimSuppressedUntilPhysicalReceipt=true\n")
        TEXT("HistoricalPid63848Current=false\n")
        TEXT("LastVerifiedStudioServicePid=72788\n")
        TEXT("GameComplete=false\n")
        TEXT("UserManualInstallRequired=false\n"),
        *FDateTime::UtcNow().ToIso8601(),
        FM.FileExists(LedgerPath) ? TEXT("true") : TEXT("false"),
        bLedgerCreated ? TEXT("true") : TEXT("false"),
        bTelemetryWritten ? TEXT("true") : TEXT("false"),
        bStudioCanonicalPresent ? TEXT("true") : TEXT("false"),
        bStudioV111Present ? TEXT("true") : TEXT("false"),
        bStudioHealthy ? TEXT("true") : TEXT("false"),
        b8877Open ? TEXT("true") : TEXT("false"),
        b8796Open ? TEXT("true") : TEXT("false"),
        b8891Open ? TEXT("true") : TEXT("false"),
        b8188Open ? TEXT("true") : TEXT("false"),
        b8810Open ? TEXT("true") : TEXT("false"),
        b8766Open ? TEXT("true") : TEXT("false"),
        b8822Open ? TEXT("true") : TEXT("false"),
        b8830Open ? TEXT("true") : TEXT("false"));

    FFileHelper::SaveStringToFile(
        Receipt,
        ReceiptPath,
        FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM);
}
