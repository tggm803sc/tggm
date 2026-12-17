#include "TGGPlayerWASDReceiptSubsystem.h"

#include "Engine/World.h"
#include "GameFramework/Pawn.h"
#include "GameFramework/PlayerController.h"
#include "InputCoreTypes.h"
#include "Misc/DateTime.h"
#include "Misc/FileHelper.h"

namespace
{
    const TCHAR* AuditReceipt =
        TEXT("C:/Users/mjaco/.tgg_master_final/betalab/candidates/R11_UNREAL_SOURCE_REPAIR/Config/TGG_WASD_PHYSICAL_INPUT_RUNTIME.ini");
}

void UTGGPlayerWASDReceiptSubsystem::OnWorldBeginPlay(UWorld& InWorld)
{
    Super::OnWorldBeginPlay(InWorld);
    if (!InWorld.IsGameWorld()) return;
    WriteReceipt(TEXT("WAITING_FOR_ACTUAL_KEY_INPUT"));
    InWorld.GetTimerManager().SetTimer(
        AuditTimer, this, &UTGGPlayerWASDReceiptSubsystem::SamplePhysicalInput,
        0.25f, true, 2.0f);
}

void UTGGPlayerWASDReceiptSubsystem::Deinitialize()
{
    if (UWorld* World = GetWorld()) World->GetTimerManager().ClearTimer(AuditTimer);
    Super::Deinitialize();
}

void UTGGPlayerWASDReceiptSubsystem::SamplePhysicalInput()
{
    UWorld* World = GetWorld();
    if (!World || !World->IsGameWorld()) return;
    ++SampleCounter;

    APlayerController* PC = World->GetFirstPlayerController();
    APawn* Pawn = PC ? PC->GetPawn() : nullptr;
    if (!PC || !PC->IsLocalController() || !Pawn)
    {
        bPositionAvailable = false;
        LastPawn.Reset();
        bLastKeyDown = false;
        if (SampleCounter % 40 == 0) WriteReceipt(TEXT("WAITING_FOR_LOCAL_PLAYER_POSSESSION"));
        return;
    }
    ++PossessedSamples;

    const FKey Keys[4] = { EKeys::W, EKeys::A, EKeys::S, EKeys::D };
    bool Down[4] = { false, false, false, false };
    bool bAnyDown = false;
    for (int32 i = 0; i < 4; ++i)
    {
        Down[i] = PC->IsInputKeyDown(Keys[i]);
        bAnyDown |= Down[i];
        if (Down[i]) ++DownSamples[i];
    }
    const FVector Position = Pawn->GetActorLocation();
    if (bPositionAvailable && LastPawn.Get() == Pawn)
    {
        const double ActualDistanceCm = FVector::Dist2D(LastPosition, Position);
        if (ActualDistanceCm >= 3.0 && (bAnyDown || bLastKeyDown))
        {
            MovementDistanceCm += ActualDistanceCm;
            for (int32 i = 0; i < 4; ++i)
            {
                if (Down[i]) ++MovingWhileDown[i];
            }
        }
    }
    LastPosition = Position;
    LastPawn = Pawn;
    bPositionAvailable = true;
    bLastKeyDown = bAnyDown;

    if (SampleCounter % 20 == 0 ||
        (MovingWhileDown[0] >= 2 && MovingWhileDown[1] >= 2 &&
         MovingWhileDown[2] >= 2 && MovingWhileDown[3] >= 2))
    {
        const int32 KeysSeen =
            (DownSamples[0] > 0 ? 1 : 0) + (DownSamples[1] > 0 ? 1 : 0) +
            (DownSamples[2] > 0 ? 1 : 0) + (DownSamples[3] > 0 ? 1 : 0);
        const int32 KeysWithMovement =
            (MovingWhileDown[0] >= 2 ? 1 : 0) +
            (MovingWhileDown[1] >= 2 ? 1 : 0) +
            (MovingWhileDown[2] >= 2 ? 1 : 0) +
            (MovingWhileDown[3] >= 2 ? 1 : 0);
        if (KeysWithMovement == 4)
            WriteReceipt(TEXT("ALL_FOUR_KEYS_AND_MOVEMENT_OBSERVED"));
        else if (KeysWithMovement > 0)
            WriteReceipt(TEXT("PARTIAL_KEY_MOVEMENT_OBSERVED"));
        else if (KeysSeen > 0)
            WriteReceipt(TEXT("KEY_DOWN_OBSERVED_NO_POSITION_PROOF"));
        else
            WriteReceipt(TEXT("WAITING_FOR_ACTUAL_KEY_INPUT"));
    }
}

void UTGGPlayerWASDReceiptSubsystem::WriteReceipt(const FString& State) const
{
    const FString Report = FString::Printf(
        TEXT("[TGGPhysicalWASD]\n")
        TEXT("Schema=TGG_PHYSICAL_WASD_MOVEMENT_RECEIPT_V1\n")
        TEXT("ObservedAtUTC=%s\nState=%s\n")
        TEXT("SamplingMethod=LOCAL_PLAYER_CONTROLLER_AND_WORLD_POSITION\n")
        TEXT("InjectedKeyEvents=0\nSimulatedMovement=false\n")
        TEXT("SampleCount=%d\nPossessedSampleCount=%d\n")
        TEXT("WKeyDownSamples=%d\nAKeyDownSamples=%d\n")
        TEXT("SKeyDownSamples=%d\nDKeyDownSamples=%d\n")
        TEXT("WMovingSamples=%d\nAMovingSamples=%d\n")
        TEXT("SMovingSamples=%d\nDMovingSamples=%d\n")
        TEXT("PhysicalDistanceWithKeyHeldCm=%.2f\n")
        TEXT("AllFourKeysMovementObserved=%s\n")
        TEXT("KeyOrMovementProofWithoutUserInput=NOT_ALLOWED\n")
        TEXT("PlayerPositionWritten=false\nInputBindingsModified=false\n")
        TEXT("ProductionSavesTouched=false\nGameComplete=false\n"),
        *FDateTime::UtcNow().ToIso8601(), *State,
        SampleCounter, PossessedSamples,
        DownSamples[0], DownSamples[1], DownSamples[2], DownSamples[3],
        MovingWhileDown[0], MovingWhileDown[1],
        MovingWhileDown[2], MovingWhileDown[3],
        MovementDistanceCm,
        (MovingWhileDown[0] >= 2 && MovingWhileDown[1] >= 2 &&
         MovingWhileDown[2] >= 2 && MovingWhileDown[3] >= 2)
            ? TEXT("true") : TEXT("false"));
    FFileHelper::SaveStringToFile(
        Report, AuditReceipt, FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM);
}