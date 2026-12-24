#include "TradeExchangeComponent.h"
#include "Net/UnrealNetwork.h"

UTradeExchangeComponent::UTradeExchangeComponent()
{
    PrimaryComponentTick.bCanEverTick = true;
    PrimaryComponentTick.TickInterval = 1.0f;
    SetIsReplicatedByDefault(true);
}

void UTradeExchangeComponent::GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& OutLifetimeProps) const
{
    Super::GetLifetimeReplicatedProps(OutLifetimeProps);
    DOREPLIFETIME(UTradeExchangeComponent, CurrentTradeState);
    DOREPLIFETIME_CONDITION(UTradeExchangeComponent, OfferRevision, COND_OwnerOnly);
}

void UTradeExchangeComponent::InitiateTradeWithPlayer(AActor* TargetPlayer)
{
    Server_RequestTrade(TargetPlayer);
}

void UTradeExchangeComponent::SetLocalOffer(const TArray<FTradeOfferItem>& Offer)
{
    Server_SetOffer(Offer);
}

void UTradeExchangeComponent::LockTradeOffer()
{
    Server_LockOffer(OfferRevision);
}

void UTradeExchangeComponent::AcceptFinalTrade()
{
    Server_AcceptTrade(OfferRevision);
}

void UTradeExchangeComponent::Server_RequestTrade_Implementation(AActor* Target)
{
    if (!GetOwner() || !GetOwner()->HasAuthority() || !IsValid(Target) || Target == GetOwner()) return;
    if (FVector::DistSquared(GetOwner()->GetActorLocation(), Target->GetActorLocation()) > FMath::Square(400.0f)) return;
    if (CurrentTradeState != ETradeState::Inactive && CurrentTradeState != ETradeState::Cancelled && CurrentTradeState != ETradeState::ProcessingComplete) return;

    UTradeExchangeComponent* Partner = Target->FindComponentByClass<UTradeExchangeComponent>();
    if (!Partner || !Target->HasAuthority() || OfferRevision == MAX_int32 || Partner->OfferRevision == MAX_int32) return;
    if (Partner->CurrentTradeState != ETradeState::Inactive && Partner->CurrentTradeState != ETradeState::Cancelled && Partner->CurrentTradeState != ETradeState::ProcessingComplete) return;
    ResetTrade(ETradeState::Inactive, false);
    Partner->ResetTrade(ETradeState::Inactive, false);

    ActiveTradePartner = Target;
    Partner->ActiveTradePartner = GetOwner();
    CurrentTradeState = ETradeState::Proposing;
    Partner->CurrentTradeState = ETradeState::Proposing;
    OnRep_CurrentTradeState();
    Partner->OnRep_CurrentTradeState();
}

bool UTradeExchangeComponent::ValidateOfferAgainstInventory(const TArray<FTradeOfferItem>& Offer) const
{
    const UInventoryComponent* Inv = GetOwner() ? GetOwner()->FindComponentByClass<UInventoryComponent>() : nullptr;
    if (!Inv || Offer.Num() > 128) return false;
    TMap<FName, int64> Required;
    for (const FTradeOfferItem& Item : Offer)
    {
        if (Item.ItemID.IsNone() || Item.Quantity <= 0) return false;
        int64& Total = Required.FindOrAdd(Item.ItemID);
        Total += Item.Quantity;
        if (Total > MAX_int32) return false;
    }
    for (const auto& Entry : Required)
    {
        const FInventoryItem* Found = Inv->InventoryArray.FindByPredicate(
            [&Entry](const FInventoryItem& Item) { return Item.ItemID == Entry.Key; });
        if (!Found || Found->Quantity < Entry.Value) return false;
    }

    return true;
}

void UTradeExchangeComponent::Server_SetOffer_Implementation(const TArray<FTradeOfferItem>& Offer)
{
    if (!GetOwner() || !GetOwner()->HasAuthority()) return;
    if (CurrentTradeState != ETradeState::Proposing || bLocalOfferLocked) return;
    if (!GetValidPartner()) { CancelPair(); return; }
    if (!ValidateOfferAgainstInventory(Offer)) return;
    if (OfferRevision == MAX_int32) return;
    LocalOffer = Offer;
    if (OfferRevision < MAX_int32) ++OfferRevision;
}

void UTradeExchangeComponent::Server_LockOffer_Implementation(int32 Revision)
{
    if (!GetOwner() || !GetOwner()->HasAuthority() || Revision != OfferRevision) return;
    if (CurrentTradeState != ETradeState::Proposing || !ValidateOfferAgainstInventory(LocalOffer)) return;
    if (!GetValidPartner()) { CancelPair(); return; }
    bLocalOfferLocked = true;

    UTradeExchangeComponent* Partner = GetValidPartner();
    if (Partner && Partner->CurrentTradeState == ETradeState::Proposing && Partner->bLocalOfferLocked)
    {
        CurrentTradeState = ETradeState::ItemsLocked;
        Partner->CurrentTradeState = ETradeState::ItemsLocked;
        OnRep_CurrentTradeState();
        Partner->OnRep_CurrentTradeState();
    }
}

void UTradeExchangeComponent::Server_AcceptTrade_Implementation(int32 Revision)
{
    if (!GetOwner() || !GetOwner()->HasAuthority() || Revision != OfferRevision) return;
    if (CurrentTradeState != ETradeState::ItemsLocked) return;
    if (!GetValidPartner()) { CancelPair(); return; }
    bLocalTradeAccepted = true;

    UTradeExchangeComponent* Partner = GetValidPartner();
    if (Partner && Partner->CurrentTradeState == ETradeState::ItemsLocked && Partner->bLocalTradeAccepted)
    {
        CurrentTradeState = ETradeState::AcceptedByBoth;
        Partner->CurrentTradeState = ETradeState::AcceptedByBoth;
        if (ExecuteTransactionSwap())
        {
            CurrentTradeState = ETradeState::ProcessingComplete;
            Partner->CurrentTradeState = ETradeState::ProcessingComplete;
        }
        else
        {
            CurrentTradeState = ETradeState::Cancelled;
            Partner->CurrentTradeState = ETradeState::Cancelled;
        }
        const bool bCompleted = CurrentTradeState == ETradeState::ProcessingComplete;
        UInventoryComponent* LocalInv = GetOwner()->FindComponentByClass<UInventoryComponent>();
        UInventoryComponent* RemoteInv = ActiveTradePartner->FindComponentByClass<UInventoryComponent>();
        OnRep_CurrentTradeState();
        if (IsValid(Partner)) Partner->OnRep_CurrentTradeState();
        if (bCompleted && IsValid(LocalInv)) LocalInv->OnInventoryUpdated.Broadcast(LocalInv->InventoryArray);
        if (bCompleted && IsValid(RemoteInv)) RemoteInv->OnInventoryUpdated.Broadcast(RemoteInv->InventoryArray);
    }
}

bool UTradeExchangeComponent::ExecuteTransactionSwap()
{
    UTradeExchangeComponent* Partner = GetValidPartner();
    UInventoryComponent* LocalInv = GetOwner() ? GetOwner()->FindComponentByClass<UInventoryComponent>() : nullptr;
    UInventoryComponent* RemoteInv = IsValid(ActiveTradePartner) ? ActiveTradePartner->FindComponentByClass<UInventoryComponent>() : nullptr;
    if (!Partner || !LocalInv || !RemoteInv || LocalInv == RemoteInv) return false;
    if (!ValidateOfferAgainstInventory(LocalOffer) || !Partner->ValidateOfferAgainstInventory(Partner->LocalOffer)) return false;

    // Stage both inventories; failure leaves both live inventories unchanged.
    TArray<FInventoryItem> LocalNext = LocalInv->InventoryArray;
    TArray<FInventoryItem> RemoteNext = RemoteInv->InventoryArray;
    auto Remove = [](TArray<FInventoryItem>& Items, const TArray<FTradeOfferItem>& Offer) -> bool
    {
        for (const FTradeOfferItem& Item : Offer)
        {
            const int32 Index = Items.IndexOfByPredicate(
                [&Item](const FInventoryItem& Existing) { return Existing.ItemID == Item.ItemID; });
            if (Index == INDEX_NONE || Items[Index].Quantity < Item.Quantity) return false;
            Items[Index].Quantity -= Item.Quantity;
            if (Items[Index].Quantity == 0) Items.RemoveAt(Index);
        }
        return true;
    };
    auto Add = [](TArray<FInventoryItem>& Items, const TArray<FTradeOfferItem>& Offer, int32 MaxSlots) -> bool
    {
        for (const FTradeOfferItem& Item : Offer)
        {
            FInventoryItem* Existing = Items.FindByPredicate(
                [&Item](const FInventoryItem& Current) { return Current.ItemID == Item.ItemID; });
            if (Existing)
            {
                if (Existing->Quantity < 0 || Existing->Quantity > MAX_int32 - Item.Quantity) return false;
                Existing->Quantity += Item.Quantity;
            }
            else
            {
                if (Items.Num() >= MaxSlots) return false;
                FInventoryItem& NewItem = Items.AddDefaulted_GetRef();
                NewItem.ItemID = Item.ItemID;
                NewItem.ItemName = FText::FromName(Item.ItemID);
                NewItem.Quantity = Item.Quantity;
            }
        }
        return true;
    };
    if (!Remove(LocalNext, LocalOffer) || !Remove(RemoteNext, Partner->LocalOffer) ||
        !Add(RemoteNext, LocalOffer, RemoteInv->MaxInventorySlots) ||
        !Add(LocalNext, Partner->LocalOffer, LocalInv->MaxInventorySlots)) return false;
    LocalInv->InventoryArray = MoveTemp(LocalNext);
    RemoteInv->InventoryArray = MoveTemp(RemoteNext);
    // Notify only after the caller has moved both trades to a terminal state.

    return true;
}

void UTradeExchangeComponent::ResetTrade(ETradeState TerminalState, bool bNotify)
{
    TradeAgeSeconds = 0.0f;
    CurrentTradeState = TerminalState;
    ActiveTradePartner = nullptr;
    LocalOffer.Reset();
    bLocalOfferLocked = false;
    bLocalTradeAccepted = false;
    if (OfferRevision < MAX_int32) ++OfferRevision;
    if (bNotify) OnRep_CurrentTradeState();
}

void UTradeExchangeComponent::OnRep_CurrentTradeState()
{
    OnTradeStateChanged.Broadcast(CurrentTradeState);
}

UTradeExchangeComponent* UTradeExchangeComponent::GetValidPartner() const
{
    if (!IsValid(GetOwner()) || !IsValid(ActiveTradePartner) || !ActiveTradePartner->HasAuthority()) return nullptr;
    if (FVector::DistSquared(GetOwner()->GetActorLocation(), ActiveTradePartner->GetActorLocation()) > FMath::Square(400.0f)) return nullptr;
    UTradeExchangeComponent* Partner = ActiveTradePartner->FindComponentByClass<UTradeExchangeComponent>();
    return IsValid(Partner) && Partner != this && Partner->ActiveTradePartner == GetOwner() ? Partner : nullptr;
}

void UTradeExchangeComponent::CancelTrade()
{
    Server_CancelTrade(OfferRevision);
}

void UTradeExchangeComponent::Server_CancelTrade_Implementation(int32 Revision)
{
    if (!GetOwner() || !GetOwner()->HasAuthority() || Revision != OfferRevision) return;
    if (CurrentTradeState != ETradeState::Proposing && CurrentTradeState != ETradeState::ItemsLocked) return;
    CancelPair();
}

void UTradeExchangeComponent::CancelPair()
{
    UTradeExchangeComponent* Partner = IsValid(ActiveTradePartner) ? ActiveTradePartner->FindComponentByClass<UTradeExchangeComponent>() : nullptr;
    // Clear both sides before notifying delegates to prevent reentrant stale state.
    if (IsValid(Partner) && Partner->ActiveTradePartner == GetOwner())
    {
        Partner->ActiveTradePartner = nullptr;
        Partner->LocalOffer.Reset();
        Partner->bLocalOfferLocked = false;
        Partner->bLocalTradeAccepted = false;
        Partner->TradeAgeSeconds = 0.0f;
        if (Partner->OfferRevision < MAX_int32) ++Partner->OfferRevision;
        Partner->CurrentTradeState = ETradeState::Cancelled;
    }
    ResetTrade(ETradeState::Cancelled);
    if (IsValid(Partner) && Partner->CurrentTradeState == ETradeState::Cancelled) Partner->OnRep_CurrentTradeState();
}

void UTradeExchangeComponent::TickComponent(float DeltaTime, ELevelTick TickType, FActorComponentTickFunction* ThisTickFunction)
{
    Super::TickComponent(DeltaTime, TickType, ThisTickFunction);
    if (!GetOwner() || !GetOwner()->HasAuthority()) return;
    if (CurrentTradeState != ETradeState::Proposing && CurrentTradeState != ETradeState::ItemsLocked) return;
    TradeAgeSeconds += DeltaTime;
    if (!GetValidPartner() || TradeAgeSeconds >= 60.0f) CancelPair();
}

void UTradeExchangeComponent::EndPlay(const EEndPlayReason::Type EndPlayReason)
{
    if (GetOwner() && GetOwner()->HasAuthority() &&
        (CurrentTradeState == ETradeState::Proposing || CurrentTradeState == ETradeState::ItemsLocked)) CancelPair();
    Super::EndPlay(EndPlayReason);
}
