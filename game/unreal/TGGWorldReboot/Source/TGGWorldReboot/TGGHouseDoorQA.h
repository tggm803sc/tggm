#pragma once
#include "CoreMinimal.h"
class ATGGRebootCharacter;
namespace TGGHouseDoorQA
{
    // Isolated review only. Tags are authored on a new map, never inferred from runtime actor names.
    bool Enabled(const ATGGRebootCharacter& Character);
    bool Toggle(ATGGRebootCharacter& Character);
    void RunAudit(ATGGRebootCharacter& Character);
}
