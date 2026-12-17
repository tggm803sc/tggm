#pragma once

#include "CoreMinimal.h"
#include "GameFramework/HUD.h"
#include "TGGRebootHUD.generated.h"

UCLASS()
class TGGWORLDREBOOT_API ATGGRebootHUD : public AHUD
{
    GENERATED_BODY()

public:
    virtual void DrawHUD() override;
};
