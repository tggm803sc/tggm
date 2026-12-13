#pragma once

#include "CoreMinimal.h"
#include "HAL/ThreadSafeCounter.h"
#include "TGGMCPServer.generated.h"

USTRUCT(BlueprintType)
struct FMPPAgentInfo
{
    GENERATED_BODY()
    UPROPERTY(EditAnywhere, BlueprintReadWrite)
    FString AgentID;

    UPROPERTY(EditAnywhere, BlueprintReadWrite)
    FString AgentName;

    UPROPERTY(EditAnywhere, BlueprintReadWrite)
    FString Capabilities;

    UPROPERTY(EditAnywhere, BlueprintReadWrite)
    bool bIsAuthorized;

    UPROPERTY(EditAnywhere, BlueprintReadWrite)
    FString LastSeen;
};

UCLASS()
class TGGAISTUDIO_API TTGGMCPServer : public UObject
{
    GENERATED_BODY()

public:
    // Singleton access
    static TTGGMCPServer& Get();

    // Register an authorized AI agent
    UFUNCTION(BlueprintCallable, Category="TGG|MCP")
    bool RegisterAgent(const FString& AgentID, const FString& AgentName, const FString& Capabilities);

    // Unregister an agent
    UFUNCTION(BlueprintCallable, Category="TGG|MCP")
    bool UnregisterAgent(const FString& AgentID);

    // Check if agent is authorized
    UFUNCTION(BlueprintCallable, Category="TGG|MCP")
    bool IsAgentAuthorized(const FString& AgentID) const;

    // Send command to authorized agent
    UFUNCTION(BlueprintCallable, Category="TGG|MCP")
    FString SendCommand(const FString& AgentID, const FString& Command);

    // Get list of authorized agents
    UFUNCTION(BlueprintCallable, Category="TGG|MCP")
    TArray<FMPPAgentInfo> GetAuthorizedAgents() const;

    // Validate agent token
    UFUNCTION(BlueprintCallable, Category="TGG|MCP")
    bool ValidateToken(const FString& Token);

private:
    TTGGMCPServer();
    ~TTGGMCPServer();

    // Prevent copying
    TTGGMCPServer(const TTGGMCPServer&) = delete;
    TTGGMCPServer& operator=(const TTGGMCPServer&) = delete;

    // Agent registry
    TMap<FString, FMPPAgentInfo> AgentRegistry;

    // Server state
    bool bIsRunning;
    FString ServerEndpoint;

    // Start server
    void StartServer();

    // Handle incoming agent request
    FString HandleAgentRequest(const FString& Request, const FString& AgentID);
};