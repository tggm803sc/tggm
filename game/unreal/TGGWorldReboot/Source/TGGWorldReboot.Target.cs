using UnrealBuildTool;
using System.Collections.Generic;

public class TGGWorldRebootTarget : TargetRules
{
    public TGGWorldRebootTarget(TargetInfo Target) : base(Target)
    {
        Type = TargetType.Game;
        DefaultBuildSettings = BuildSettingsVersion.V7;
        IncludeOrderVersion = EngineIncludeOrderVersion.Latest;
        ExtraModuleNames.Add("TGGWorldReboot");
    }
}
