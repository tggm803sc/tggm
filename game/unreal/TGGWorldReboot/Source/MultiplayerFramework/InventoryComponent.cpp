#include "InventoryComponent.h"
#include "Net/UnrealNetwork.h"

UInventoryComponent::UInventoryComponent()
{
    PrimaryComponentTick.bCanEverTick = false;
    SetIsReplicatedByDefault(true);
}

void UInventoryComponent::GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& OutLifetimeProps) const
{
    Super::GetLifetimeReplicatedProps(OutLifetimeProps);
    DOREPLIFETIME(UInventoryComponent, InventoryArray);
}

bool UInventoryComponent::AddItem(FName ItemID, FText ItemName, int32 Quantity)
{
    if (!GetOwner() || !GetOwner()->HasAuthority() || Quantity <= 0 || ItemID.IsNone()) return false;
    for (FInventoryItem& Item : InventoryArray)
    {
        if (Item.ItemID == ItemID)
        {
            if (Item.Quantity < 0 || Item.Quantity > MAX_int32 - Quantity) return false;
            Item.Quantity += Quantity;
            OnInventoryUpdated.Broadcast(InventoryArray);
            return true;
        }
    }
    if (InventoryArray.Num() >= MaxInventorySlots) return false;
    FInventoryItem& NewItem = InventoryArray.AddDefaulted_GetRef();
    NewItem.ItemID = ItemID;
    NewItem.ItemName = ItemName;
    NewItem.Quantity = Quantity;
    OnInventoryUpdated.Broadcast(InventoryArray);
    return true;
}

bool UInventoryComponent::RemoveItem(FName ItemID, int32 Quantity)
{
    if (!GetOwner() || !GetOwner()->HasAuthority() || Quantity <= 0) return false;
    for (int32 i=0;i<InventoryArray.Num();++i)
    {
        if (InventoryArray[i].ItemID == ItemID)
        {
            if (InventoryArray[i].Quantity < Quantity) return false;
            InventoryArray[i].Quantity -= Quantity;
            if (InventoryArray[i].Quantity == 0) InventoryArray.RemoveAt(i);
            OnInventoryUpdated.Broadcast(InventoryArray);
            return true;
        }
    }
    return false;
}

void UInventoryComponent::OnRep_InventoryArray()
{
    OnInventoryUpdated.Broadcast(InventoryArray);
}

#if !UE_BUILD_SHIPPING
int32 UInventoryComponent::TGG_TestQuantity(FName ItemID) const
{
    for (const FInventoryItem& Item : InventoryArray)
        if (Item.ItemID == ItemID) return Item.Quantity;
    return 0;
}
#endif
