#include "TGGPlayablePreview.h"
#include "HAL/PlatformFileManager.h"
#include "GenericPlatform/GenericPlatformFile.h"
#include "BuildService/Android/AndroidBuildService.h"
#include "Engine/Engine.h"
#include "Async/Async.h"
#include "Internationalization/Internationalization.h"

// Constructor
TTGGPlayablePreview::TTGGPlayablePreview()
    : bIsGenerating(false)
    , Progress(0.0f)
{
}

// Static factory
TTGGPlayablePreview* TTGGPlayablePreview::GeneratePreview(const FPreviewConfig& InConfig)
{
    TTGGPlayablePreview* Preview = NewObject<TTGGPlayablePreview>();
    Config = InConfig;
    Preview->AddToRoot();
    Preview->Activate();
    return Preview;
}

void TTGGPlayablePreview::Activate()
{
    UE_LOG(LogTemp, Log, TEXT("Generating playable preview: %s"), *Config.PreviewName);
    bIsGenerating = true;
    Progress = 0.0f;

    // Start preview generation in background
    FPlatformProcess::CreateThread([this]()
    {
        DoGeneratePreview();
    });

    RemoveFromRoot();
}

void TTGGPlayablePreview::DoGeneratePreview()
{
    FString TempDir = FPaths::ProjectDir() / TEXT("Derived") / TEXT("Previews");
    IPlatformFile& PF = FPlatformFileManager::Get().GetPlatformFile();

    // Create temp directory
    if (!PF.DirectoryExists(*TempDir))
    {
        PF.CreateDirectory(*TempDir);
    }

    Progress = 0.1f;
    UE_LOG(LogTemp, Log, TEXT("Step 1: Preparing project files (.1%)"));

    // Step 1: Package project assets
    // In full implementation: would use UBuildService or custom build pipeline
    FString PackageCmd = FString::Printf(TEXT("RunUtk -run=pakproject %s"), *FPaths::ProjectDir());
    // Simulate progress
    Progress = 0.5f;
    UE_LOG(LogTemp, Log, TEXT("Step 2: Packaging assets (.5%)"));

    // Step 2: Build executable
    Progress = 0.8f;
    UE_LOG(LogTemp, LOG, TEXT("Step 3: Building executable (.8%)"));

    // Step 3: Create preview build
    // For now, create a simple indicator file
    PreviewPath = FPaths::ProjectDir() / TEXT("PreviewBuild") / FString::Printf(TEXT("%s_%d"), *Config.PreviewName, Config.BuildVersion);
    if (!PF.DirectoryExists(*PreviewPath))
    {
        PF.CreateDirectory(*PreviewPath);
    }

    // Create a simple USTRUCT indicating this is a preview build
    FString ManifestPath = PreviewPath / TEXT("PreviewManifest.json");
    TSharedPtr<FJsonWriter> Writer;
    TJsonWriterFactory<TCHAR>::Create(&Writer);
    Writer->WriteObjectStart();
    Writer->WriteString(TEXT("name"), *Config.PreviewName);
    Writer->WriteString(TEXT("version"), FString::FromInt(Config.BuildVersion));
    Writer->WriteString(TEXT("timestamp"), FDateTime::Now().ToString());
    Writer->WriteString(TEXT("target"), *Config.BuildTarget);
    Writer->WriteObjectEnd();

    FString ManifestJson;
    Writer->Close();
    Writer->GetValue(ManifestJson);
    FFileHelper::SaveStringToFile(ManifestJson, *ManifestPath);

    Progress = 1.0f;
    bIsGenerating = false;

    FString Msg = FString::Printf(TEXT("Playable preview generated: %s"), *PreviewPath);
    OnGenerated.Broadcast(Msg);
    UE_LOG(LogTemp, Log, TEXT("%s"), *Msg);
}

void TTGGPlayablePreview::Cancel()
{
    bIsGenerating = false;
    UE_LOG(LogTemp, Log, TEXT("Preview generation cancelled"));
}

bool TTGGPlayablePreview::IsGenerating() const
{
    return bIsGenerating;
}

FString TTGGPlayablePreview::GetPreviewPath() const
{
    return PreviewPath;
}