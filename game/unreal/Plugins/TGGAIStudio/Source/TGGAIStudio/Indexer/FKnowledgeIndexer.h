#pragma once

#include "CoreMinimal.h"
#include "Containers/Map.h"

class TGGAISTUDIO_API FKnowledgeIndexer
{
public:
    FKnowledgeIndexer();
    ~FKnowledgeIndexer();

    void StartIndexing(const FString& ProjectPath);
    void StopIndexing();
    float GetIndexProgress() const { return IndexProgress; }
    bool IsIndexing() const { return bIsIndexing; }
    TMap<FString, FString> GetIndex() const { return IndexData; }

private:
    FString ProjectRoot;
    TMap<FString, FString> IndexData;
    bool bIsIndexing;
    float IndexProgress;

    void IndexProjectContent();
    void IndexSourceFiles(const FString& Dir);
    void IndexBlueprints(const FString& Dir);
    void IndexConfigs(const FString& Dir);
    void IndexShaders(const FString& Dir);
    void IndexTextures(const FString& Dir);
    void IndexMeshes(const FString& Dir);
    FString ReadFile(const FString& Path) const;
    void SaveIndex() const;
    void LoadIndex();
    TMap<FString, FString> ParseIndexJson(const FString& Json) const;
};