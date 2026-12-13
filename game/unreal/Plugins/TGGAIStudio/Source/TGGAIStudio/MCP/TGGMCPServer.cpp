#include "TGGMCPServer.h"
#include "HAL/RunnableThread.h"
#include "HAL/CriticalSection.h"
#include "Misc/ScopeLock.h"
#include "Serialization/JsonSerializer.h"
#include "Dom/Json.h"

// Singleton implementation
TTGGMCPServer& TTGGMCPServer::Get()
{
    static TTGGMCPServer Instance;
    return Instance;
}

TTGGMCPServer::TTGGMCPServer()
    : bIsRunning(false)
{
}

TTGGMCPServer::~TTGGMCPServer()
{
    bIsRunning = false;
}

bool TTGGMCPServer::RegisterAgent(const FString& AgentID, const FString& AgentName, const FString& Capabilities)
{
    FScopeLock Lock(&CriticalSection);

    FMPPAgentInfo Info;
    Info.AgentID = AgentID;
    Info.AgentName = AgentName;
    Info.Capabilities = Capabilities;
    Info.bIsAuthorized = true;
    Info.LastSeen = FDateTime::Now().ToString();

    AgentRegistry.Add(AgentID, Info);
    UE_LOG(LogTemp, Log, TEXT("Agent registered: %s (%s)"), *AgentID, *AgentName);
    return true;
}

bool TTGGMCPServer::UnregisterAgent(const FString& AgentID)
{
    FScopeLock Lock(&CriticalSection);
    return AgentRegistry.Remove(AgentID) > 0;
}

bool TTGGMCPServer::IsAgentAuthorized(const FString& AgentID) const
{
    FScopeLock Lock(&CriticalSection);
    auto It = AgentRegistry.Find(AgentID);
    return It != nullptr && It->bIsAuthorized;
}

FString TTGGMCPServer::SendCommand(const FString& AgentID, const FString& Command)
{
    FScopeLock Lock(&CriticalSection);

    auto It = AgentRegistry.Find(AgentID);
    if (It && It->bIsAuthorized)
    {
        // In a real implementation, this would send the command to the agent
        // via RPC, network message, or direct communication
        UE_LOG(LogTemp, Log, TEXT("Command sent to agent %s: %s"), *AgentID, *Command);
        return FString::Printf(TEXT("Command acknowledged by %s"), *It->AgentName);
    }

    return FString(TEXT("Agent not found or not authorized"));
}

TArray<FMPPAgentInfo> TTGGMCPServer::GetAuthorizedAgents() const
{
    FScopeLock Lock(&CriticalSection);
    TArray<FMPPAgentInfo> Result;
    for (const auto& Pair : AgentRegistry)
    {
        if (Pair.Value.bIsAuthorized)
        {
            Result.Add(Pair.Value);
        }
    }
    return Result;
}

bool TTGGMCPServer::ValidateToken(const FString& Token)
{
    // In a full implementation, would validate the auth token
    // against a secure store or authentication service
    return !Token.IsEmpty(); // Simplified: any non-empty token is valid
}

void TTGGMCPServer::StartServer()
{
    bIsRunning = true;
    UE_LOG(LogTemp, Log, TEXT("TGG MCP Server starting on endpoint: %s"), *ServerEndpoint);
    // Would start a listening socket/port for agent connections
}

FString TTGGMCPServer::HandleAgentRequest(const FString& Request, const FString& AgentID)
{
    // Parse and route agent requests
    // This could include: asset requests, computation tasks, status updates, etc.
    if (Request.Contains(TEXT("status")))
    {
        return FString::Printf(TEXT("Agent %s status: online"), *AgentID);
    }
    if (Request.Contains(TEXT("asset")))
    {
        return FString(TEXT("Asset request handled"));
    }
    return FString(TEXT("Request handled"));
}