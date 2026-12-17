#pragma once
#include "CoreMinimal.h"
#include "Components/ActorComponent.h"
#include "InventoryComponent.h"
#include "TradeExchangeComponent.generated.h"

UENUM(BlueprintType)
enum class ETradeState : uint8 { Inactive, Proposing, ItemsLocked, AcceptedByBoth, ProcessingComplete, Cancelled };

USTRUCT(BlueprintType)
struct FTradeOfferItem
{
    GENERATED_BODY()
    UPROPERTY(EditAnywhere, BlueprintReadWrite) FName ItemID;
    UPROPERTY(EditAnywhere, BlueprintReadWrite) int32 Quantity = 0;
};

DECLARE_DYNAMIC_MULTICAST_DELEGATE_OneParam(FOnTradeStateChangedSignature, ETradeState, NewState);

UCLASS(ClassGroup=(Custom), meta=(BlueprintSpawnableComponent))
class MULTIPLAYERFRAMEWORK_API UTradeExchangeComponent : public UActorComponent
{
    GENERATED_BODY()
public:
    UTradeExchangeComponent();
    virtual void GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& OutLifetimeProps) const override;

    UFUNCTION(BlueprintCallable) void InitiateTradeWithPlayer(AActor* TargetPlayer);
    UFUNCTION(BlueprintCallable) void SetLocalOffer(const TArray<FTradeOfferItem>& Offer);
    UFUNCTION(BlueprintCallable) void LockTradeOffer();
    UFUNCTION(BlueprintCallable) void AcceptFinalTrade();
    UFUNCTION(BlueprintCallable) void CancelTrade();
    virtual void EndPlay(const EEndPlayReason::Type EndPlayReason) override;
    virtual void TickComponent(float DeltaTime, ELevelTick TickType, FActorComponentTickFunction* ThisTickFunction) override;

    UPROPERTY(BlueprintAssignable) FOnTradeStateChangedSignature OnTradeStateChanged;

#if !UE_BUILD_SHIPPING
    ETradeState TGG_TestState() const { return CurrentTradeState; }
    int32 TGG_TestRevision() const { return OfferRevision; }
#endif

protected:
    UPROPERTY(ReplicatedUsing=OnRep_CurrentTradeState) ETradeState CurrentTradeState = ETradeState::Inactive;
    UFUNCTION() void OnRep_CurrentTradeState();

private:
    UPROPERTY() AActor* ActiveTradePartner = nullptr;
    UPROPERTY() TArray<FTradeOfferItem> LocalOffer;
    bool bLocalOfferLocked = false;
    bool bLocalTradeAccepted = false;
    UPROPERTY(Replicated) int32 OfferRevision = 0;
    float TradeAgeSeconds = 0.0f;

    UFUNCTION(Server, Reliable) void Server_RequestTrade(AActor* Target);
    UFUNCTION(Server, Reliable) void Server_SetOffer(const TArray<FTradeOfferItem>& Offer);
    UFUNCTION(Server, Reliable) void Server_LockOffer(int32 Revision);
    UFUNCTION(Server, Reliable) void Server_AcceptTrade(int32 Revision);

    UFUNCTION(Server, Reliable) void Server_CancelTrade(int32 Revision);
    UTradeExchangeComponent* GetValidPartner() const;
    void CancelPair();
    bool ValidateOfferAgainstInventory(const TArray<FTradeOfferItem>& Offer) const;
    bool ExecuteTransactionSwap();
    void ResetTrade(ETradeState TerminalState, bool bNotify = true);
};
