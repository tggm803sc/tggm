#include "Tests/TGGRuntimeClientProbeComponent.h"
#include "GameFramework/Pawn.h"

void UTGGRuntimeClientProbeComponent::BeginPlay()
{
    Super::BeginPlay();

    const APawn* Pawn = Cast<APawn>(GetOwner());
    if (Pawn && Pawn->IsLocallyControlled())
    {
        UE_LOG(LogTemp, Display, TEXT("TGG_CLIENT_READY"));
    }
}
