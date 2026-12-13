#include "FKnowledgeIndexer.h"
#include "HAL/PlatformFileManager.h"
#include "GenericPlatform/GenericPlatformFile.h"
#include "Misc/FeedbackContext.h"
#include "Serialization/JsonSerializer.h"
#include "Dom/Json.h"
#include "FileHelper.h"

FKnowledgeIndexer::FKnowledgeIndexer()
    : bIsIndexing(false), IndexProgress(0.0f)
{
}

FKnowledgeIndexer::~FKnowledgeIndexer() { StopIndexing(); }

void FKnowledgeIndexer::StartIndexing(const FString& ProjectPath)
{
    if (bIsIndexing) return;
    bIsIndexing = true; IndexProgress = 0.0f; ProjectRoot = ProjectPath;
    FPlatformProcess::CreateThread([this](){ IndexProjectContent(); });
    FPlatformProcess::CreateThread([this](){ SaveIndex(); });
}

void FKnowledgeIndexer::StopIndexing() { bIsIndexing = false; }

float FKnowledgeIndexer::GetIndexProgress() const { return IndexProgress; }
bool FKnowledgeIndexer::IsIndexing() const { return bIsIndexing; }
TMap<FString, FString> FKnowledgeIndexer::GetIndex() const { return IndexData; }

void FKnowledgeIndexer::IndexProjectContent()
{
    IndexSourceFiles(FPaths::ProjectSourceDir());
    IndexBlueprints(FPaths::ProjectContentDir() / TEXT("Blueprints"));
    IndexConfigs(FPaths::ProjectConfigDir());
    IndexShaders(FPaths::ProjectContentDir() / TEXT("Shaders"));
    IndexTextures(FPaths::ProjectContentDir() / TEXT("Textures"));
    IndexMeshes(FPaths::ProjectContentDir() / TEXT("Meshes"));
    IndexProgress = 1.0f;
}

void FKnowledgeIndexer::IndexSourceFiles(const FString& Dir)
{
    IPlatformFile& PF = FPlatformFileManager::Get().GetPlatformFile();
    if (!FPaths::DirectoryExists(Dir)) return;
    TArray<FString> Files; PF.FindFiles(Files, *Dir, TEXT("*.cpp;*.h"), true, false);
    for (const FString& F : Files)
    {
        if (!bIsIndexing) break;
        FString P = FPaths::Combine(*Dir, *F);
        FString C = ReadFile(P);
        if (!C.IsEmpty()) IndexData.Add(FPaths::GetBaseFilename(F), C.Left(200));
    }
}

void FKnowledgeIndexer::IndexBlueprints(const FString& Dir)
{
    IPlatformFile& PF = FPlatformFileManager::Get().GetPlatformFile();
    if (!FPaths::DirectoryExists(Dir)) return;
    TArray<FString> Files; PF.FindFiles(Files, *Dir, TEXT("*.uasset"), true, false);
    for (const FString& F : Files)
    {
        if (!bIsIndexing) break;
        FString P = FPaths::Combine(*Dir, *F);
        FString C = ReadFile(P);
        if (!C.IsEmpty()) IndexData.Add(FPaths::GetBaseFilename(F), BP + F);
    }
}

void FKnowledgeIndexer::IndexConfigs(const FString& Dir)
{
    IPlatformFile& PF = FPlatformFileManager::Get().GetPlatformFile();
    if (!FPaths::DirectoryExists(Dir)) return;
    TArray<FString> Files; PF.FindFiles(Files, *Dir, TEXT("*.ini;*.yaml;*.json"), true, false);
    for (const FString& F : Files)
    {
        if (!bIsIndexing) break;
        FString P = FPaths::Combine(*Dir, *F);
        FString C = ReadFile(P);
        if (!C.IsEmpty()) IndexData.Add(FPaths::GetBaseFilename(F), Cfg + F);
    }
}

void FKnowledgeIndexer::IndexShaders(const FString& Dir)
{
    IPlatformFile& PF = FPlatformFileManager::Get().GetPlatformFile();
    if (!FPaths::DirectoryExists(Dir)) return;
    TArray<FString> Files; PF.FindFiles(Files, *Dir, TEXT("*.usf;*.vertex"), true, false);
    for (const FString& F : Files)
    {
        if (!bIsIndexing) break;
        FString P = FPaths::Combine(*Dir, *F);
        FString C = ReadFile(P);
        if (!C.IsEmpty()) IndexData.Add(FPaths::GetBaseFilename(F), Shd + F);
    }
}

void FKnowledgeIndexer::IndexTextures(const FString& Dir)
{
    IPlatformFile& PF = FPlatformFileManager::Get().GetPlatformFile();
    if (!FPaths::DirectoryExists(Dir)) return;
    TArray<FString> Files; PF.FindFiles(Files, *Dir, TEXT("*.tga;*.png"), true, false);
    for (const FString& F : Files)
    {
        if (!bIsIndexing) break;
        FString P = FPaths::Combine(*Dir, *F);
        IndexData.Add(FPaths::GetBaseFilename(F), Tx + F);
    }
}

void FKnowledgeIndexer::IndexMeshes(const FString& Dir)
{
    IPlatformFile& PF = FPlatformFileManager::Get().GetPlatformFile();
    if (!FPaths::DirectoryExists(Dir)) return;
    TArray<FString> Files; PF.FindFiles(Files, *Dir, TEXT("*.uasset"), true, false);
    for (const FString& F : Files)
    {
        if (!bIsIndexing) break;
        FString P = FPaths::Combine(*Dir, *F);
        FString C = ReadFile(P);
        if (!C.IsEmpty()) IndexData.Add(FPaths::GetBaseFilename(F), Msh + F);
    }
}

FString FKnowledgeIndexer::ReadFile(const FString& P) const
{
    FString R; TArray<uint8> D;
    if (FFileHelper::LoadFileToArray(D, *P) && D.Num() > 0)
        R = FString(ANSICHAR*, D.GetData(), FMath::Min(D.Num(), 3000));
    return R;
}

void FKnowledgeIndexer::SaveIndex() const
{
    FString P = FPaths::ProjectDir() / TEXT("TGGKnowledgeIndex.json");
    TSharedPtr<TJsonWriter<TCHAR, TDefaultJsonTraits<TCHAR>>> W;
    TJsonWriterFactory<TCHAR>::Create(&W);
    W->WriteObjectStart();
    for (const auto& Pair : IndexData) W->WriteValue(Pair.Key, Pair.Value);
    W->WriteObjectEnd();
    FString J; W->Close(); J = W->GetBuffer();
    FFileHelper::SaveStringToFile(J, *P);
}

void FKnowledgeIndexer::LoadIndex()
{
    FString P = FPaths::ProjectDir() / TEXT("TGGKnowledgeIndex.json");
    if (FPlatformFileManager::Get().GetPlatformFile().FileExists(*P))
    {
        FString J; FFileHelper::LoadStringFromFile(J, *P);
        IndexData = ParseIndexJson(J);
    }
}

TMap<FString, FString> FKnowledgeIndexer::ParseIndexJson(const FString& J) const
{
    TMap<FString, FString> R;
    TSharedPtr<TJsonObject> O; TJsonReader<TCHAR>::ReadObject(O, J);
    if (O.IsValid())
    {
        for (auto& V : O->Values)
        {
            if (V->Type == EJson::String) R.Add(V->Key, V->AsString());
        }
    }
    return R;
}