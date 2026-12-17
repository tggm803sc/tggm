using UnrealBuildTool;
using System.Collections.Generic;

public class MultiplayerFrameworkServerTarget : TargetRules
{
    public MultiplayerFrameworkServerTarget(TargetInfo Target) : base(Target)
    {
        Type = TargetType.Server;
        DefaultBuildSettings = BuildSettingsVersion.V5;
        IncludeOrderVersion = EngineIncludeOrderVersion.Unreal5_4;
        ExtraModuleNames.Add("MultiplayerFramework");
    }
}
