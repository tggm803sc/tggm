#pragma once
#include "CoreMinimal.h"

/*
 * Transport security contract.
 *
 * Do not implement application "encryption" with XOR. Multiplayer payloads
 * must travel through an authenticated encrypted transport (TLS/DTLS or the
 * platform/engine secure transport). This class intentionally fails closed
 * until the runtime transport reports that authenticated encryption is active.
 */
class FNetworkDataEncryption
{
public:
    static bool RequireAuthenticatedTransport(bool bTransportAuthenticated)
    {
        return ensureAlwaysMsgf(
            bTransportAuthenticated,
            TEXT("Authenticated encrypted transport is required"));
    }
};
