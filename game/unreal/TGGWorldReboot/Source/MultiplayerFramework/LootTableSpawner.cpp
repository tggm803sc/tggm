#include "LootTableSpawner.h"

ULootTableSpawner::ULootTableSpawner()
{
    PrimaryComponentTick.bCanEverTick = false;
}

void ULootTableSpawner::AuthoritativeRollLootDrop(TArray<FName>& OutDroppedItemIDs, TArray<int32>& OutQuantities)
{
    OutDroppedItemIDs.Reset();
    OutQuantities.Reset();

    if (!GetOwner() || !GetOwner()->HasAuthority() || LootTableEntries.Num() == 0) return;
    if (FMath::FRandRange(0.0f,100.0f) > BaseDropChancePercentage) return;

    int32 TotalWeight = 0;
    for (const FLootDropEntry& Entry : LootTableEntries)
    {
        if (Entry.DropWeight > 0 && Entry.MinQuantity > 0 && Entry.MaxQuantity >= Entry.MinQuantity)
            TotalWeight += Entry.DropWeight;
    }
    if (TotalWeight <= 0) return;

    int32 Roll = FMath::RandRange(1,TotalWeight);
    int32 Cursor = 0;
    for (const FLootDropEntry& Entry : LootTableEntries)
    {
        if (Entry.DropWeight <= 0 || Entry.MinQuantity <= 0 || Entry.MaxQuantity < Entry.MinQuantity) continue;
        Cursor += Entry.DropWeight;
        if (Roll <= Cursor)
        {
            OutDroppedItemIDs.Add(Entry.ItemID);
            OutQuantities.Add(FMath::RandRange(Entry.MinQuantity,Entry.MaxQuantity));
            break;
        }
    }
}

#if !UE_BUILD_SHIPPING
bool ULootTableSpawner::TGG_TestTableValid() const
{
    if (BaseDropChancePercentage < 0.0f || BaseDropChancePercentage > 100.0f) return false;
    for (const FLootDropEntry& Entry : LootTableEntries)
        if (Entry.ItemID.IsNone() || Entry.DropWeight <= 0 || Entry.MinQuantity <= 0 || Entry.MaxQuantity < Entry.MinQuantity)
            return false;
    return true;
}
#endif
