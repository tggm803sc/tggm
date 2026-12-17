#include "TGGMultiNodeRegistrySubsystem.h"

#include "Common/UdpSocketBuilder.h"
#include "Dom/JsonObject.h"
#include "Engine/World.h"
#include "HAL/PlatformProcess.h"
#include "HAL/PlatformTime.h"
#include "IPAddress.h"
#include "Interfaces/IPv4/IPv4Address.h"
#include "Misc/DateTime.h"
#include "Misc/FileHelper.h"
#include "Serialization/JsonSerializer.h"
#include "Serialization/JsonReader.h"
#include "SocketSubsystem.h"
#include "Sockets.h"
#include "TimerManager.h"

namespace
{
    const TCHAR* RegistryReceiptPath =
        TEXT("C:/Users/mjaco/.tgg_master_final/betalab/candidates/R11_UNREAL_SOURCE_REPAIR/Config/TGG_MULTI_NODE_REGISTRY_RECEIPT.ini");

    const TCHAR* RegistryConfigPath =
        TEXT("C:/Users/mjaco/.tgg_master_final/betalab/candidates/R11_UNREAL_SOURCE_REPAIR/Config/TGG_MULTI_NODE_REGISTRY.ini");
}

void UTGGMultiNodeRegistrySubsystem::OnWorldBeginPlay(UWorld& InWorld)
{
    Super::OnWorldBeginPlay(InWorld);

    if (!InWorld.IsGameWorld())
    {
        return;
    }

    InitializeNodeTable();
    StartHeartbeatListener();

    if (HeartbeatSocket)
    {
        InWorld.GetTimerManager().SetTimer(
            PollTimer,
            this,
            &UTGGMultiNodeRegistrySubsystem::PollHeartbeats,
            0.25f,
            true);

        InWorld.GetTimerManager().SetTimer(
            WriteTimer,
            this,
            &UTGGMultiNodeRegistrySubsystem::WriteRegistryReceipt,
            1.0f,
            true);

        WriteRegistryReceipt();
    }
}

void UTGGMultiNodeRegistrySubsystem::Deinitialize()
{
    if (UWorld* World = GetWorld())
    {
        World->GetTimerManager().ClearTimer(PollTimer);
        World->GetTimerManager().ClearTimer(WriteTimer);
    }

    StopHeartbeatListener();
    Super::Deinitialize();
}

void UTGGMultiNodeRegistrySubsystem::InitializeNodeTable()
{
    Nodes.Reset();

    FTGGNodeHeartbeatState Studio;
    Studio.NodeName = TEXT("the-studio");
    Studio.Role = TEXT("MASTER_ORCHESTRATOR");
    Studio.Hostname = FPlatformProcess::ComputerName();
    Studio.SourceIp = TEXT("local");
    Studio.bIsolated = false;
    Studio.LastSeenSeconds = FPlatformTime::Seconds();
    Nodes.Add(Studio.NodeName, Studio);

    FTGGNodeHeartbeatState Laptop;
    Laptop.NodeName = TEXT("laptop-deck");
    Laptop.Role = TEXT("DOWNSTREAM_CONTROL_DECK");
    Laptop.bIsolated = false;
    Nodes.Add(Laptop.NodeName, Laptop);

    FTGGNodeHeartbeatState C9;
    C9.NodeName = TEXT("c9");
    C9.Role = TEXT("ISOLATED_CREATIVE_NODE");
    C9.bIsolated = true;
    Nodes.Add(C9.NodeName, C9);
}

void UTGGMultiNodeRegistrySubsystem::StartHeartbeatListener()
{
    StopHeartbeatListener();

    HeartbeatSocket = FUdpSocketBuilder(TEXT("TGGMultiNodeHeartbeatMaster"))
        .AsNonBlocking()
        .AsReusable()
        .BoundToAddress(FIPv4Address::Any)
        .BoundToPort(HeartbeatPort)
        .WithReceiveBufferSize(256 * 1024);

    if (!HeartbeatSocket)
    {
        return;
    }

    const FString Config = FString::Printf(
        TEXT("[TGGMultiNodeRegistry]\n")
        TEXT("Schema=TGG_MULTI_NODE_REGISTRY_CONFIG_V1\n")
        TEXT("HeartbeatPort=%d\n")
        TEXT("HeartbeatIntervalSeconds=3\n")
        TEXT("StaleAfterSeconds=%.0f\n")
        TEXT("MasterNode=the-studio\n")
        TEXT("ExpectedNodes=the-studio,laptop-deck,c9\n")
        TEXT("RequireAllThreeForClusterPass=true\n")
        TEXT("HeartbeatOnly=true\n")
        TEXT("CommandsOverHeartbeatChannel=false\n")
        TEXT("C9Isolated=true\n"),
        HeartbeatPort,
        StaleAfterSeconds);

    FFileHelper::SaveStringToFile(
        Config,
        RegistryConfigPath,
        FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM);
}

void UTGGMultiNodeRegistrySubsystem::StopHeartbeatListener()
{
    if (!HeartbeatSocket)
    {
        return;
    }

    HeartbeatSocket->Close();

    if (ISocketSubsystem* SocketSubsystem =
        ISocketSubsystem::Get(PLATFORM_SOCKETSUBSYSTEM))
    {
        SocketSubsystem->DestroySocket(HeartbeatSocket);
    }

    HeartbeatSocket = nullptr;
}

void UTGGMultiNodeRegistrySubsystem::AcceptHeartbeat(
    const FString& NodeName,
    const FString& Role,
    const FString& Hostname,
    const FString& SourceIp,
    bool bIsolated)
{
    FTGGNodeHeartbeatState* Existing = Nodes.Find(NodeName);
    if (!Existing)
    {
        return;
    }

    Existing->Role = Role.IsEmpty() ? Existing->Role : Role;
    Existing->Hostname = Hostname;
    Existing->SourceIp = SourceIp;
    Existing->bIsolated = bIsolated;
    Existing->LastSeenSeconds = FPlatformTime::Seconds();
}

void UTGGMultiNodeRegistrySubsystem::PollHeartbeats()
{
    if (!HeartbeatSocket)
    {
        return;
    }

    uint32 PendingSize = 0;

    while (HeartbeatSocket->HasPendingData(PendingSize))
    {
        const int32 BufferSize =
            FMath::Clamp<int32>(static_cast<int32>(PendingSize), 1, 8192);

        TArray<uint8> Buffer;
        Buffer.SetNumZeroed(BufferSize + 1);

        int32 BytesRead = 0;
        TSharedRef<FInternetAddr> SourceAddr =
            ISocketSubsystem::Get(PLATFORM_SOCKETSUBSYSTEM)->CreateInternetAddr();

        if (!HeartbeatSocket->RecvFrom(
                Buffer.GetData(),
                BufferSize,
                BytesRead,
                *SourceAddr) ||
            BytesRead <= 0)
        {
            continue;
        }

        Buffer[BytesRead] = 0;

        const FString JsonText = UTF8_TO_TCHAR(
            reinterpret_cast<const ANSICHAR*>(Buffer.GetData()));

        TSharedPtr<FJsonObject> JsonObject;
        const TSharedRef<TJsonReader<>> Reader =
            TJsonReaderFactory<>::Create(JsonText);

        if (!FJsonSerializer::Deserialize(Reader, JsonObject) ||
            !JsonObject.IsValid())
        {
            continue;
        }

        FString Type;
        FString Node;
        FString Role;
        FString Hostname;
        bool bIsolated = false;

        JsonObject->TryGetStringField(TEXT("type"), Type);
        JsonObject->TryGetStringField(TEXT("node"), Node);
        JsonObject->TryGetStringField(TEXT("role"), Role);
        JsonObject->TryGetStringField(TEXT("hostname"), Hostname);
        JsonObject->TryGetBoolField(TEXT("isolated"), bIsolated);

        Node = Node.ToLower();

        if (Type != TEXT("TGG_NODE_HEARTBEAT_V1"))
        {
            continue;
        }

        if (Node != TEXT("the-studio") &&
            Node != TEXT("laptop-deck") &&
            Node != TEXT("c9"))
        {
            continue;
        }

        AcceptHeartbeat(
            Node,
            Role,
            Hostname,
            SourceAddr->ToString(false),
            bIsolated);
    }

    if (FTGGNodeHeartbeatState* Studio = Nodes.Find(TEXT("the-studio")))
    {
        Studio->LastSeenSeconds = FPlatformTime::Seconds();
    }
}

bool UTGGMultiNodeRegistrySubsystem::IsNodeConnected(
    const FString& NodeName,
    double NowSeconds) const
{
    const FTGGNodeHeartbeatState* Node = Nodes.Find(NodeName);

    return Node &&
        Node->LastSeenSeconds >= 0.0 &&
        (NowSeconds - Node->LastSeenSeconds) <= StaleAfterSeconds;
}

void UTGGMultiNodeRegistrySubsystem::WriteRegistryReceipt()
{
    const double NowSeconds = FPlatformTime::Seconds();

    const bool bStudioConnected =
        IsNodeConnected(TEXT("the-studio"), NowSeconds);
    const bool bLaptopConnected =
        IsNodeConnected(TEXT("laptop-deck"), NowSeconds);
    const bool bC9Connected =
        IsNodeConnected(TEXT("c9"), NowSeconds);
    const bool bAllThree =
        bStudioConnected && bLaptopConnected && bC9Connected;

    const auto StatusText = [this, NowSeconds](const FString& Name)
    {
        const FTGGNodeHeartbeatState* Node = Nodes.Find(Name);
        if (!Node || Node->LastSeenSeconds < 0.0)
        {
            return FString(TEXT("UNSEEN"));
        }
        return IsNodeConnected(Name, NowSeconds)
            ? FString(TEXT("CONNECTED"))
            : FString(TEXT("OFFLINE"));
    };

    const auto AgeText = [NowSeconds](const FTGGNodeHeartbeatState* Node)
    {
        if (!Node || Node->LastSeenSeconds < 0.0)
        {
            return FString(TEXT("N/A"));
        }
        return FString::Printf(
            TEXT("%.2f"),
            NowSeconds - Node->LastSeenSeconds);
    };

    const FTGGNodeHeartbeatState* Studio = Nodes.Find(TEXT("the-studio"));
    const FTGGNodeHeartbeatState* Laptop = Nodes.Find(TEXT("laptop-deck"));
    const FTGGNodeHeartbeatState* C9 = Nodes.Find(TEXT("c9"));

    const FString Receipt = FString::Printf(
        TEXT("[TGGMultiNodeRegistryReceipt]\n")
        TEXT("Schema=TGG_MULTI_NODE_REGISTRY_RECEIPT_V1\n")
        TEXT("ObservedAtUnix=%lld\n")
        TEXT("HeartbeatPort=%d\n")
        TEXT("StaleAfterSeconds=%.0f\n")
        TEXT("AllThreeConnected=%s\n")
        TEXT("\n")
        TEXT("[Node.the-studio]\n")
        TEXT("Status=%s\n")
        TEXT("Role=MASTER_ORCHESTRATOR\n")
        TEXT("Hostname=%s\n")
        TEXT("SourceIp=%s\n")
        TEXT("AgeSeconds=%s\n")
        TEXT("Isolated=false\n")
        TEXT("\n")
        TEXT("[Node.laptop-deck]\n")
        TEXT("Status=%s\n")
        TEXT("Role=DOWNSTREAM_CONTROL_DECK\n")
        TEXT("Hostname=%s\n")
        TEXT("SourceIp=%s\n")
        TEXT("AgeSeconds=%s\n")
        TEXT("Isolated=false\n")
        TEXT("\n")
        TEXT("[Node.c9]\n")
        TEXT("Status=%s\n")
        TEXT("Role=ISOLATED_CREATIVE_NODE\n")
        TEXT("Hostname=%s\n")
        TEXT("SourceIp=%s\n")
        TEXT("AgeSeconds=%s\n")
        TEXT("Isolated=true\n")
        TEXT("\n")
        TEXT("[Safety]\n")
        TEXT("HeartbeatOnly=true\n")
        TEXT("CommandsOverHeartbeatChannel=false\n")
        TEXT("C9BuildMutationAllowed=false\n")
        TEXT("C9RenderMutationAllowed=false\n"),
        FDateTime::UtcNow().ToUnixTimestamp(),
        HeartbeatPort,
        StaleAfterSeconds,
        bAllThree ? TEXT("true") : TEXT("false"),
        *StatusText(TEXT("the-studio")),
        Studio ? *Studio->Hostname : TEXT(""),
        Studio ? *Studio->SourceIp : TEXT(""),
        *AgeText(Studio),
        *StatusText(TEXT("laptop-deck")),
        Laptop ? *Laptop->Hostname : TEXT(""),
        Laptop ? *Laptop->SourceIp : TEXT(""),
        *AgeText(Laptop),
        *StatusText(TEXT("c9")),
        C9 ? *C9->Hostname : TEXT(""),
        C9 ? *C9->SourceIp : TEXT(""),
        *AgeText(C9));

    FFileHelper::SaveStringToFile(
        Receipt,
        RegistryReceiptPath,
        FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM);
}
