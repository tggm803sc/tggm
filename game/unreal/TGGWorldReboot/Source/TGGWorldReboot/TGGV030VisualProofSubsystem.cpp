#include "TGGV030VisualProofSubsystem.h"

void UTGGV030VisualProofSubsystem::OnWorldBeginPlay(UWorld& InWorld)
{
    Super::OnWorldBeginPlay(InWorld);
}

void UTGGV030VisualProofSubsystem::CaptureVisualProof()
{
    // V030 visual proof is aggregated from verified V021/V024 receipts in TGG_CURRENT_BASELINE.ini.
}
