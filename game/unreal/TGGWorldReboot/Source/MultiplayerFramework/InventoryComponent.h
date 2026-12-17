#pragma once
#include "CoreMinimal.h"
#include "Components/ActorComponent.h"
#include "InventoryComponent.generated.h"

USTRUCT(BlueprintType)
struct FInventoryItem
{
    GENERATED_BODY()
    UPROPERTY(EditAnywhere, BlueprintReadWrite) FName ItemID;
    UPROPERTY(EditAnywhere, BlueprintReadWrite) FText ItemName;
    UPROPERTY(EditAnywhere, BlueprintReadWrite) int32 Quantity = 0;
};

DECLARE_DYNAMIC_MULTICAST_DELEGATE_OneParam(FOnInventoryUpdatedSignature, const TArray<FInventoryItem>&, CurrentInventory);

UCLASS(ClassGroup=(Custom), meta=(BlueprintSpawnableComponent))
class MULTIPLAYERFRAMEWORK_API UInventoryComponent : public UActorComponent
{
    GENERATED_BODY()
    friend class UTradeExchangeComponent;
public:
    UInventoryComponent();
    virtual void GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& OutLifetimeProps) const override;
    UFUNCTION(BlueprintCallable, BlueprintAuthorityOnly) bool AddItem(FName ItemID, FText ItemName, int32 Quantity);
    UFUNCTION(BlueprintCallable, BlueprintAuthorityOnly) bool RemoveItem(FName ItemID, int32 Quantity);
    UPROPERTY(BlueprintAssignable) FOnInventoryUpdatedSignature OnInventoryUpdated;
#if !UE_BUILD_SHIPPING
    int32 TGG_TestQuantity(FName ItemID) const;
#endif

protected:
    UPROPERTY(ReplicatedUsing=OnRep_InventoryArray) TArray<FInventoryItem> InventoryArray;
    UPROPERTY(EditDefaultsOnly) int32 MaxInventorySlots = 20;
    UFUNCTION() void OnRep_InventoryArray();
};
