#pragma once
#include "CoreMinimal.h"
#include "Components/ActorComponent.h"
#include "LootTableSpawner.generated.h"

USTRUCT(BlueprintType)
struct FLootDropEntry
{
    GENERATED_BODY()
    UPROPERTY(EditAnywhere) FName ItemID;
    UPROPERTY(EditAnywhere) FText ItemName;
    UPROPERTY(EditAnywhere) int32 DropWeight = 1;
    UPROPERTY(EditAnywhere) int32 MinQuantity = 1;
    UPROPERTY(EditAnywhere) int32 MaxQuantity = 1;
};

UCLASS(ClassGroup=(Custom), meta=(BlueprintSpawnableComponent))
class MULTIPLAYERFRAMEWORK_API ULootTableSpawner : public UActorComponent
{
    GENERATED_BODY()
public:
    ULootTableSpawner();
    UFUNCTION(BlueprintCallable, BlueprintAuthorityOnly)
    void AuthoritativeRollLootDrop(TArray<FName>& OutDroppedItemIDs, TArray<int32>& OutQuantities);
#if !UE_BUILD_SHIPPING
    bool TGG_TestTableValid() const;
#endif
protected:
    UPROPERTY(EditDefaultsOnly) TArray<FLootDropEntry> LootTableEntries;
    UPROPERTY(EditDefaultsOnly, meta=(ClampMin="0.0", ClampMax="100.0")) float BaseDropChancePercentage = 75.0f;
};
