using UnrealBuildTool;

public class MultiplayerFramework : ModuleRules
{
    public MultiplayerFramework(ReadOnlyTargetRules Target) : base(Target)
    {
        PCHUsage = PCHUsageMode.UseExplicitOrSharedPCHs;

        PublicDependencyModuleNames.AddRange(new string[]
        {
            "Core",
            "CoreUObject",
            "Engine",
            "InputCore",
            "EnhancedInput",
            "UMG",
            "AIModule",
            "GameplayTasks",
            "HTTP",
            "Json",
            "JsonUtilities"
        });
    }
}
