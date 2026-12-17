#include "TGGV110Port8877ResolverSubsystem.h"

#include "Engine/World.h"
#include "Misc/DateTime.h"
#include "Misc/FileHelper.h"

void UTGGV110Port8877ResolverSubsystem::OnWorldBeginPlay(UWorld& InWorld)
{
    Super::OnWorldBeginPlay(InWorld);

    if (!InWorld.IsGameWorld())
    {
        return;
    }

    const FString Receipt = FString::Printf(
        TEXT("[TGGV110Port8877Resolver]\n")
        TEXT("Schema=TGG_V110_PORT8877_RESOLVER_V2\n")
        TEXT("ObservedAtUtc=%s\n")
        TEXT("State=PRESERVE_REELLAB_8877\n")
        TEXT("ProcessTerminationPerformed=false\n")
        TEXT("StudioOSDedicatedPort=8878\n"),
        *FDateTime::UtcNow().ToIso8601());

    FFileHelper::SaveStringToFile(
        Receipt,
        TEXT("C:/Users/mjaco/.tgg_master_final/betalab/candidates/R11_UNREAL_SOURCE_REPAIR/Config/TGG_V110_PORT8877_RESOLVER.ini"),
        FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM);
}

void UTGGV110Port8877ResolverSubsystem::Deinitialize()
{
    Super::Deinitialize();
}
