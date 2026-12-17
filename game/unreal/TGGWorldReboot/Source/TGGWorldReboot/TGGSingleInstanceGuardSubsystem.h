#pragma once
#include "CoreMinimal.h"
#include "Subsystems/GameInstanceSubsystem.h"
#include "TGGSingleInstanceGuardSubsystem.generated.h"

// AUTO promotion guard: newest verified build may coexist briefly with the
// previous TGGWorldReboot until V025 restores one runtime owner.
UCLASS()
class TGGWORLDREBOOT_API UTGGSingleInstanceGuardSubsystem : public UGameInstanceSubsystem
{
    GENERATED_BODY()

public:
    virtual void Initialize(FSubsystemCollectionBase& Collection) override;
    virtual void Deinitialize() override;

private:
    void* InstanceMutex = nullptr;
};
