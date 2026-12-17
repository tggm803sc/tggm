using UnrealBuildTool;

public class TGGWorldReboot : ModuleRules
{
    public TGGWorldReboot(ReadOnlyTargetRules Target) : base(Target)
    {
        PCHUsage = PCHUsageMode.UseExplicitOrSharedPCHs;
        PublicDependencyModuleNames.AddRange(new string[]
        {
            "Core",
            "CoreUObject",
            "Engine",
            "InputCore",
            "UMG",
            "Slate",
            "SlateCore",
            "AssetRegistry",
            "Networking",
            "Sockets",
            "Json",
            "JsonUtilities",
            "ImageWrapper"
        });
    }
}
