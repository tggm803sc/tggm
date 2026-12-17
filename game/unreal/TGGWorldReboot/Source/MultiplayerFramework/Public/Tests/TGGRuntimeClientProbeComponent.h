#pragma once

#include "CoreMinimal.h"
#include "Components/ActorComponent.h"
#include "TGGRuntimeClientProbeComponent.generated.h"

UCLASS(ClassGroup=(TGG), meta=(BlueprintSpawnableComponent))
class MULTIPLAYERFRAMEWORK_API UTGGRuntimeClientProbeComponent : public UActorComponent
{
    GENERATED_BODY()

public:
    virtual void BeginPlay() override;
};
