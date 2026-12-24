#pragma once

#include "CoreMinimal.h"
#include "Subsystems/WorldSubsystem.h"
#include "TGGMultiNodeRegistrySubsystem.generated.h"

class FSocket;

USTRUCT()
struct FTGGNodeHeartbeatState
{
    GENERATED_BODY()

    FString NodeName;
    FString Role;
    FString Hostname;
    FString SourceIp;
    bool bIsolated = false;
    double LastSeenSeconds = -1.0;
};

UCLASS()
class TGGWORLDREBOOT_API UTGGMultiNodeRegistrySubsystem : public UWorldSubsystem
{
    GENERATED_BODY()

public:
    // Legacy operator/QA tool: not instantiated by the playable game.
    // Migrate to an isolated, explicitly authorized external runner before re-enabling.
    virtual bool ShouldCreateSubsystem(UObject* Outer) const override { return false; }
    virtual void OnWorldBeginPlay(UWorld& InWorld) override;
    virtual void Deinitialize() override;

private:
    static constexpr int32 HeartbeatPort = 8891;
    static constexpr double StaleAfterSeconds = 15.0;

    FSocket* HeartbeatSocket = nullptr;
    FTimerHandle PollTimer;
    FTimerHandle WriteTimer;
    TMap<FString, FTGGNodeHeartbeatState> Nodes;

    void InitializeNodeTable();
    void StartHeartbeatListener();
    void PollHeartbeats();
    void WriteRegistryReceipt();
    void StopHeartbeatListener();

    void AcceptHeartbeat(
        const FString& NodeName,
        const FString& Role,
        const FString& Hostname,
        const FString& SourceIp,
        bool bIsolated);

    bool IsNodeConnected(const FString& NodeName, double NowSeconds) const;
};
