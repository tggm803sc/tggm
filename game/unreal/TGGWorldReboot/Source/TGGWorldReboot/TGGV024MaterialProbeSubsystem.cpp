#include "TGGV024MaterialProbeSubsystem.h"
#include "AssetRegistry/AssetData.h"

#include "AssetRegistry/AssetRegistryModule.h"
#include "TGGRebootVehicle.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/StaticMesh.h"
#include "Engine/World.h"
#include "EngineUtils.h"
#include "Materials/MaterialInterface.h"
#include "Misc/FileHelper.h"
#include "Modules/ModuleManager.h"
#include "TimerManager.h"

namespace
{
    FString JoinScalarParameters(UMaterialInterface* Material)
    {
        if (!Material)
        {
            return TEXT("MISSING");
        }

        TArray<FMaterialParameterInfo> Infos;
        TArray<FGuid> Guids;
        Material->GetAllScalarParameterInfo(Infos, Guids);

        FString Out;
        for (const FMaterialParameterInfo& Info : Infos)
        {
            float Value = 0.0f;
            Material->GetScalarParameterValue(Info, Value);

            if (!Out.IsEmpty())
            {
                Out += TEXT("|");
            }

            Out += Info.Name.ToString();
            Out += TEXT("=");
            Out += FString::SanitizeFloat(Value);
        }

        return Out.IsEmpty() ? TEXT("NONE") : Out;
    }

    FString JoinVectorParameters(UMaterialInterface* Material)
    {
        if (!Material)
        {
            return TEXT("MISSING");
        }

        TArray<FMaterialParameterInfo> Infos;
        TArray<FGuid> Guids;
        Material->GetAllVectorParameterInfo(Infos, Guids);

        FString Out;
        for (const FMaterialParameterInfo& Info : Infos)
        {
            FLinearColor Value = FLinearColor::Black;
            Material->GetVectorParameterValue(Info, Value);

            if (!Out.IsEmpty())
            {
                Out += TEXT("|");
            }

            Out += Info.Name.ToString();
            Out += TEXT("=");
            Out += FString::Printf(
                TEXT("%.4f,%.4f,%.4f,%.4f"),
                Value.R, Value.G, Value.B, Value.A);
        }

        return Out.IsEmpty() ? TEXT("NONE") : Out;
    }

    FString ProbeMaterial(const TCHAR* Label, const TCHAR* Path)
    {
        UMaterialInterface* Material = LoadObject<UMaterialInterface>(nullptr, Path);

        FString Out;
        Out += Label;
        Out += TEXT("_Loaded=");
        Out += Material ? TEXT("true\n") : TEXT("false\n");

        Out += Label;
        Out += TEXT("_Path=");
        Out += Path;
        Out += TEXT("\n");

        if (!Material)
        {
            return Out;
        }

        Out += Label;
        Out += TEXT("_ScalarParameters=");
        Out += JoinScalarParameters(Material);
        Out += TEXT("\n");

        Out += Label;
        Out += TEXT("_VectorParameters=");
        Out += JoinVectorParameters(Material);
        Out += TEXT("\n");

        Out += Label;
        Out += TEXT("_BlendMode=");
        Out += FString::FromInt(static_cast<int32>(Material->GetBlendMode()));
        Out += TEXT("\n");

        return Out;
    }

    bool LooksLikeVehiclePBRMaterial(const FString& Name)
    {
        const FString Lower = Name.ToLower();
        return
            Lower.Contains(TEXT("chrome")) ||
            Lower.Contains(TEXT("metal")) ||
            Lower.Contains(TEXT("paint")) ||
            Lower.Contains(TEXT("car")) ||
            Lower.Contains(TEXT("vehicle")) ||
            Lower.Contains(TEXT("steel")) ||
            Lower.Contains(TEXT("silver")) ||
            Lower.Contains(TEXT("gold")) ||
            Lower.Contains(TEXT("aluminum")) ||
            Lower.Contains(TEXT("aluminium"));
    }

    FString ProbeCookedCandidates()
    {
        FAssetRegistryModule& RegistryModule =
            FModuleManager::LoadModuleChecked<FAssetRegistryModule>(TEXT("AssetRegistry"));

        TArray<FAssetData> Assets;
        RegistryModule.Get().GetAssetsByClass(
            UMaterialInterface::StaticClass()->GetClassPathName(),
            Assets,
            true);

        FString Out;
        int32 CandidateCount = 0;
        int32 LoadedCount = 0;
        int32 WithMetallicName = 0;
        int32 WithRoughnessName = 0;
        int32 WithSpecularName = 0;

        for (const FAssetData& Asset : Assets)
        {
            const FString AssetName = Asset.AssetName.ToString();
            const FString ObjectPath = Asset.GetSoftObjectPath().ToString();

            if (!LooksLikeVehiclePBRMaterial(AssetName) &&
                !LooksLikeVehiclePBRMaterial(ObjectPath))
            {
                continue;
            }

            ++CandidateCount;
            if (CandidateCount > 40)
            {
                break;
            }

            UMaterialInterface* Material = Cast<UMaterialInterface>(Asset.GetAsset());
            if (!Material)
            {
                continue;
            }

            ++LoadedCount;
            const FString Scalars = JoinScalarParameters(Material);
            const FString Vectors = JoinVectorParameters(Material);

            if (Scalars.Contains(TEXT("Metallic"), ESearchCase::IgnoreCase))
            {
                ++WithMetallicName;
            }
            if (Scalars.Contains(TEXT("Roughness"), ESearchCase::IgnoreCase))
            {
                ++WithRoughnessName;
            }
            if (Scalars.Contains(TEXT("Specular"), ESearchCase::IgnoreCase))
            {
                ++WithSpecularName;
            }

            Out += FString::Printf(
                TEXT("Candidate_%02d_Path=%s\n")
                TEXT("Candidate_%02d_Scalars=%s\n")
                TEXT("Candidate_%02d_Vectors=%s\n"),
                LoadedCount, *ObjectPath,
                LoadedCount, *Scalars,
                LoadedCount, *Vectors);
        }

        Out += FString::Printf(
            TEXT("CookedMaterialAssetCount=%d\n")
            TEXT("FilteredCandidateCount=%d\n")
            TEXT("LoadedCandidateCount=%d\n")
            TEXT("CandidatesWithMetallicNamedScalar=%d\n")
            TEXT("CandidatesWithRoughnessNamedScalar=%d\n")
            TEXT("CandidatesWithSpecularNamedScalar=%d\n"),
            Assets.Num(),
            CandidateCount,
            LoadedCount,
            WithMetallicName,
            WithRoughnessName,
            WithSpecularName);

        return Out;
    }

    FString ProbeLiveVehicleMaterialSlots(UWorld* World)
    {
        FString Out;
        if (!World)
        {
            return TEXT("LiveVehicleResolved=false\nReason=NO_WORLD\n");
        }

        ATGGRebootVehicle* Vehicle = nullptr;
        for (TActorIterator<ATGGRebootVehicle> It(World); It; ++It)
        {
            Vehicle = *It;
            break;
        }

        if (!Vehicle)
        {
            return TEXT("LiveVehicleResolved=false\nReason=NO_VEHICLE\n");
        }

        TArray<UStaticMeshComponent*> Components;
        Vehicle->GetComponents<UStaticMeshComponent>(Components);

        UStaticMeshComponent* BodyComponent = nullptr;
        for (UStaticMeshComponent* Component : Components)
        {
            if (Component && Component->GetName() == TEXT("Body"))
            {
                BodyComponent = Component;
                break;
            }
        }

        if (!BodyComponent)
        {
            return TEXT("LiveVehicleResolved=false\nReason=NO_BODY_COMPONENT\n");
        }

        UStaticMesh* Mesh = BodyComponent->GetStaticMesh();
        Out += TEXT("LiveVehicleResolved=true\n");
        Out += TEXT("LiveBodyMesh=");
        Out += Mesh ? Mesh->GetPathName() : TEXT("NONE");
        Out += TEXT("\n");
        Out += TEXT("LiveBodyMaterialCount=");
        Out += FString::FromInt(BodyComponent->GetNumMaterials());
        Out += TEXT("\n");

        const TArray<FStaticMaterial>* StaticMaterials =
            Mesh ? &Mesh->GetStaticMaterials() : nullptr;

        const int32 MaterialCount = BodyComponent->GetNumMaterials();
        for (int32 Index = 0; Index < MaterialCount; ++Index)
        {
            UMaterialInterface* Material = BodyComponent->GetMaterial(Index);
            const FString SlotName =
                (StaticMaterials && StaticMaterials->IsValidIndex(Index))
                    ? (*StaticMaterials)[Index].MaterialSlotName.ToString()
                    : TEXT("UNKNOWN");

            Out += FString::Printf(TEXT("LiveSlot_%02d_Name=%s\n"), Index, *SlotName);
            Out += FString::Printf(
                TEXT("LiveSlot_%02d_Material=%s\n"),
                Index,
                Material ? *Material->GetPathName() : TEXT("NONE"));

            if (Material)
            {
                Out += FString::Printf(
                    TEXT("LiveSlot_%02d_Scalars=%s\n"),
                    Index,
                    *JoinScalarParameters(Material));
                Out += FString::Printf(
                    TEXT("LiveSlot_%02d_Vectors=%s\n"),
                    Index,
                    *JoinVectorParameters(Material));
            }
        }

        return Out;
    }
}

void UTGGV024MaterialProbeSubsystem::OnWorldBeginPlay(UWorld& InWorld)
{
    Super::OnWorldBeginPlay(InWorld);

    if (!InWorld.IsGameWorld())
    {
        return;
    }

    FTimerHandle DeferredProbeTimer;
    InWorld.GetTimerManager().SetTimer(
        DeferredProbeTimer,
        this,
        &UTGGV024MaterialProbeSubsystem::WriteProbe,
        2.0f,
        false);
}

void UTGGV024MaterialProbeSubsystem::WriteProbe()
{
    const FString ReceiptPath =
        TEXT("C:/Users/mjaco/.tgg_master_final/betalab/candidates/R11_UNREAL_SOURCE_REPAIR/Config/TGG_V024_MATERIAL_CAPABILITY_RECEIPT.ini");

    FString Receipt =
        TEXT("[TGGWorldV024MaterialCapability]\n")
        TEXT("Schema=TGG_WORLD_V024_MATERIAL_CAPABILITY_V2\n")
        TEXT("InspectProcesses=false\n");

    Receipt += ProbeMaterial(
        TEXT("BasicShape"),
        TEXT("/Engine/BasicShapes/BasicShapeMaterial.BasicShapeMaterial"));

    Receipt += ProbeMaterial(
        TEXT("DefaultMaterial"),
        TEXT("/Engine/EngineMaterials/DefaultMaterial.DefaultMaterial"));

    Receipt += ProbeMaterial(
        TEXT("WorldGrid"),
        TEXT("/Engine/EngineMaterials/WorldGridMaterial.WorldGridMaterial"));

    Receipt += ProbeCookedCandidates();
    Receipt += ProbeLiveVehicleMaterialSlots(GetWorld());

    FFileHelper::SaveStringToFile(
        Receipt,
        *ReceiptPath,
        FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM);
}
