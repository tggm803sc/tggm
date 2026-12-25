#include "TGGV024PBRMasterScanSubsystem.h"
#include "AssetRegistry/AssetData.h"

#include "AssetRegistry/AssetRegistryModule.h"
#include "Engine/World.h"
#include "Materials/MaterialInterface.h"
#include "Misc/FileHelper.h"
#include "Modules/ModuleManager.h"

namespace
{
    FString GetScalarNames(UMaterialInterface* Material)
    {
        if (!Material)
        {
            return TEXT("NONE");
        }

        TArray<FMaterialParameterInfo> Infos;
        TArray<FGuid> Guids;
        Material->GetAllScalarParameterInfo(Infos, Guids);

        FString Out;
        for (const FMaterialParameterInfo& Info : Infos)
        {
            if (!Out.IsEmpty())
            {
                Out += TEXT("|");
            }
            Out += Info.Name.ToString();
        }

        return Out.IsEmpty() ? TEXT("NONE") : Out;
    }

    FString GetVectorNames(UMaterialInterface* Material)
    {
        if (!Material)
        {
            return TEXT("NONE");
        }

        TArray<FMaterialParameterInfo> Infos;
        TArray<FGuid> Guids;
        Material->GetAllVectorParameterInfo(Infos, Guids);

        FString Out;
        for (const FMaterialParameterInfo& Info : Infos)
        {
            if (!Out.IsEmpty())
            {
                Out += TEXT("|");
            }
            Out += Info.Name.ToString();
        }

        return Out.IsEmpty() ? TEXT("NONE") : Out;
    }

    bool ContainsAny(const FString& Haystack, std::initializer_list<const TCHAR*> Names)
    {
        for (const TCHAR* Name : Names)
        {
            if (Haystack.Contains(Name, ESearchCase::IgnoreCase))
            {
                return true;
            }
        }
        return false;
    }
}

void UTGGV024PBRMasterScanSubsystem::OnWorldBeginPlay(UWorld& InWorld)
{
    Super::OnWorldBeginPlay(InWorld);

    if (!InWorld.IsGameWorld())
    {
        return;
    }

    InWorld.GetTimerManager().SetTimer(
        ScanTimer,
        this,
        &UTGGV024PBRMasterScanSubsystem::RunScan,
        2.5f,
        false);
}

void UTGGV024PBRMasterScanSubsystem::RunScan()
{
    const FString ReceiptPath =
        TEXT("C:/Users/mjaco/.tgg_master_final/betalab/candidates/R11_UNREAL_SOURCE_REPAIR/Config/TGG_V024_PBR_MASTER_SCAN_RECEIPT.ini");

    FAssetRegistryModule& RegistryModule =
        FModuleManager::LoadModuleChecked<FAssetRegistryModule>(TEXT("AssetRegistry"));

    TArray<FAssetData> Assets;
    RegistryModule.Get().GetAssetsByClass(
        UMaterialInterface::StaticClass()->GetClassPathName(),
        Assets,
        true);

    FString Lines;
    int32 Loaded = 0;
    int32 MetallicNamed = 0;
    int32 RoughnessNamed = 0;
    int32 Both = 0;
    int32 StrongCandidates = 0;

    for (const FAssetData& Asset : Assets)
    {
        UMaterialInterface* Material = Cast<UMaterialInterface>(Asset.GetAsset());
        if (!Material)
        {
            continue;
        }

        ++Loaded;

        const FString Scalars = GetScalarNames(Material);
        const FString Vectors = GetVectorNames(Material);

        const bool bHasMetallic = ContainsAny(
            Scalars,
            {TEXT("Metallic"), TEXT("Metalness"), TEXT("MetallicAmount"), TEXT("MetallicValue")});

        const bool bHasRoughness = ContainsAny(
            Scalars,
            {TEXT("Roughness"), TEXT("RoughnessAmount"), TEXT("RoughnessValue")});

        const bool bHasColor = ContainsAny(
            Vectors,
            {TEXT("BaseColor"), TEXT("Base Color"), TEXT("Color"), TEXT("Tint"), TEXT("Albedo")});

        const bool bHasSpecular = ContainsAny(
            Scalars + TEXT("|") + Vectors,
            {TEXT("Specular")});

        if (bHasMetallic)
        {
            ++MetallicNamed;
        }
        if (bHasRoughness)
        {
            ++RoughnessNamed;
        }
        if (bHasMetallic && bHasRoughness)
        {
            ++Both;
        }

        if (bHasMetallic && bHasRoughness && bHasColor)
        {
            ++StrongCandidates;

            Lines += FString::Printf(
                TEXT("Candidate_%02d_Path=%s\n")
                TEXT("Candidate_%02d_BlendMode=%d\n")
                TEXT("Candidate_%02d_Scalars=%s\n")
                TEXT("Candidate_%02d_Vectors=%s\n")
                TEXT("Candidate_%02d_HasSpecular=%s\n"),
                StrongCandidates,
                *Asset.GetSoftObjectPath().ToString(),
                StrongCandidates,
                static_cast<int32>(Material->GetBlendMode()),
                StrongCandidates,
                *Scalars,
                StrongCandidates,
                *Vectors,
                StrongCandidates,
                bHasSpecular ? TEXT("true") : TEXT("false"));

            if (StrongCandidates >= 30)
            {
                break;
            }
        }
    }

    const bool bPass = StrongCandidates > 0;

    const FString Receipt = FString::Printf(
        TEXT("[TGGWorldV024PBRMasterScan]\n")
        TEXT("Schema=TGG_WORLD_V024_PBR_MASTER_SCAN_V1\n")
        TEXT("OverallPass=%s\n")
        TEXT("CookedAssetCount=%d\n")
        TEXT("LoadedMaterialCount=%d\n")
        TEXT("MetallicNamedCount=%d\n")
        TEXT("RoughnessNamedCount=%d\n")
        TEXT("BothMetallicAndRoughnessCount=%d\n")
        TEXT("StrongCandidateCount=%d\n")
        TEXT("InspectProcesses=false\n")
        TEXT("%s"),
        bPass ? TEXT("true") : TEXT("false"),
        Assets.Num(),
        Loaded,
        MetallicNamed,
        RoughnessNamed,
        Both,
        StrongCandidates,
        *Lines);

    FFileHelper::SaveStringToFile(
        Receipt,
        *ReceiptPath,
        FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM);
}
