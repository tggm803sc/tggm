#include "TGGV024MaterialParameterAuditSubsystem.h"

#include "TGGRebootVehicle.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/World.h"
#include "EngineUtils.h"
#include "Materials/MaterialInterface.h"
#include "Misc/FileHelper.h"

void UTGGV024MaterialParameterAuditSubsystem::OnWorldBeginPlay(UWorld& InWorld)
{
    Super::OnWorldBeginPlay(InWorld);

    if (!InWorld.IsGameWorld())
    {
        return;
    }

    InWorld.GetTimerManager().SetTimer(
        AuditTimer,
        this,
        &UTGGV024MaterialParameterAuditSubsystem::RunAudit,
        2.5f,
        false);
}

void UTGGV024MaterialParameterAuditSubsystem::RunAudit()
{
    const FString ReceiptPath =
        TEXT("C:/Users/mjaco/.tgg_master_final/betalab/candidates/R11_UNREAL_SOURCE_REPAIR/Config/TGG_V024_MATERIAL_PARAMETER_AUDIT_RECEIPT.ini");

    UWorld* World = GetWorld();
    ATGGRebootVehicle* Vehicle = nullptr;

    if (World)
    {
        for (TActorIterator<ATGGRebootVehicle> It(World); It; ++It)
        {
            Vehicle = *It;
            break;
        }
    }

    if (!Vehicle)
    {
        FFileHelper::SaveStringToFile(
            TEXT("[TGGWorldV024MaterialParameterAudit]\nOverallPass=false\nReason=NO_VEHICLE\n"),
            *ReceiptPath,
            FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM);
        return;
    }

    UStaticMeshComponent* Body = nullptr;
    TArray<UStaticMeshComponent*> Components;
    Vehicle->GetComponents<UStaticMeshComponent>(Components);

    for (UStaticMeshComponent* Component : Components)
    {
        if (Component && Component->GetName() == TEXT("Body"))
        {
            Body = Component;
            break;
        }
    }

    if (!Body)
    {
        FFileHelper::SaveStringToFile(
            TEXT("[TGGWorldV024MaterialParameterAudit]\nOverallPass=false\nReason=NO_BODY\n"),
            *ReceiptPath,
            FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM);
        return;
    }

    FString Lines;
    int32 MaterialCount = 0;
    int32 ScalarCount = 0;
    int32 VectorCount = 0;

    for (int32 Slot = 0; Slot < Body->GetNumMaterials(); ++Slot)
    {
        UMaterialInterface* Material = Body->GetMaterial(Slot);
        if (!Material)
        {
            Lines += FString::Printf(TEXT("Slot_%02d=NONE\n"), Slot);
            continue;
        }

        ++MaterialCount;
        Lines += FString::Printf(TEXT("Slot_%02d_Path=%s\n"), Slot, *Material->GetPathName());

        TArray<FMaterialParameterInfo> ScalarInfos;
        TArray<FGuid> ScalarIds;
        Material->GetAllScalarParameterInfo(ScalarInfos, ScalarIds);

        Lines += FString::Printf(TEXT("Slot_%02d_ScalarCount=%d\n"), Slot, ScalarInfos.Num());

        for (int32 I = 0; I < ScalarInfos.Num(); ++I)
        {
            float Value = 0.0f;
            const bool bGot = Material->GetScalarParameterValue(ScalarInfos[I], Value);

            Lines += FString::Printf(
                TEXT("Slot_%02d_Scalar_%02d=%s|%.6f|Resolved:%s\n"),
                Slot,
                I,
                *ScalarInfos[I].Name.ToString(),
                Value,
                bGot ? TEXT("true") : TEXT("false"));

            ++ScalarCount;
        }

        TArray<FMaterialParameterInfo> VectorInfos;
        TArray<FGuid> VectorIds;
        Material->GetAllVectorParameterInfo(VectorInfos, VectorIds);

        Lines += FString::Printf(TEXT("Slot_%02d_VectorCount=%d\n"), Slot, VectorInfos.Num());

        for (int32 I = 0; I < VectorInfos.Num(); ++I)
        {
            FLinearColor Value = FLinearColor::Black;
            const bool bGot = Material->GetVectorParameterValue(VectorInfos[I], Value);

            Lines += FString::Printf(
                TEXT("Slot_%02d_Vector_%02d=%s|%.6f,%.6f,%.6f,%.6f|Resolved:%s\n"),
                Slot,
                I,
                *VectorInfos[I].Name.ToString(),
                Value.R,
                Value.G,
                Value.B,
                Value.A,
                bGot ? TEXT("true") : TEXT("false"));

            ++VectorCount;
        }
    }

    const bool bPass = MaterialCount == 8;

    const FString Receipt = FString::Printf(
        TEXT("[TGGWorldV024MaterialParameterAudit]\n")
        TEXT("Schema=TGG_WORLD_V024_MATERIAL_PARAMETER_AUDIT_V1\n")
        TEXT("OverallPass=%s\n")
        TEXT("MaterialCount=%d\n")
        TEXT("TotalScalarParameters=%d\n")
        TEXT("TotalVectorParameters=%d\n")
        TEXT("InspectProcesses=false\n")
        TEXT("%s"),
        bPass ? TEXT("true") : TEXT("false"),
        MaterialCount,
        ScalarCount,
        VectorCount,
        *Lines);

    FFileHelper::SaveStringToFile(
        Receipt,
        *ReceiptPath,
        FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM);
}
