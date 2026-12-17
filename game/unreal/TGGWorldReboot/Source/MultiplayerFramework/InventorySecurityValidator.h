#pragma once

#include "CoreMinimal.h"
#include "Misc/SecureHash.h"

/*
 * Server-side integrity helper.
 * This is NOT a replacement for TLS. The secret must be provided by the
 * server/runtime secret store and never compiled into the client.
 */
class FInventorySecurityValidator
{
public:
    static FString GenerateTransactionDigest(
        const FName& ItemID,
        int32 Quantity,
        const FString& AccountID,
        int64 TransactionCount,
        const FString& ServerSecret)
    {
        checkf(!ServerSecret.IsEmpty(), TEXT("ServerSecret must not be empty"));
        const FString Payload = FString::Printf(
            TEXT("%s|%d|%s|%lld"),
            *ItemID.ToString(),
            Quantity,
            *AccountID,
            TransactionCount);

        // UE's FSHA256 is used here as a digest primitive. Production HMAC
        // should be supplied by the server crypto/TLS layer where available.
        FTCHARToUTF8 SecretUtf8(*ServerSecret);
        FTCHARToUTF8 PayloadUtf8(*Payload);
        TArray<uint8> Bytes;
        Bytes.Append(reinterpret_cast<const uint8*>(SecretUtf8.Get()), SecretUtf8.Length());
        Bytes.Append(reinterpret_cast<const uint8*>(PayloadUtf8.Get()), PayloadUtf8.Length());

        uint8 Hash[32];
        FSHA256::HashBuffer(Bytes.GetData(), Bytes.Num(), Hash);
        return BytesToHex(Hash, UE_ARRAY_COUNT(Hash));
    }

    static bool ValidateTransactionPacket(
        const FString& ClientDigest,
        const FName& ItemID,
        int32 Quantity,
        const FString& AccountID,
        int64 TransactionCount,
        const FString& ServerSecret)
    {
        if (Quantity <= 0 || ServerSecret.IsEmpty())
        {
            return false;
        }

        return ClientDigest.Equals(
            GenerateTransactionDigest(ItemID, Quantity, AccountID, TransactionCount, ServerSecret),
            ESearchCase::CaseSensitive);
    }
};
