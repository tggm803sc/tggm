#include "TGGV024MaterialAuditSubsystem.h"

#include "TGGRebootVehicle.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/StaticMesh.h"
#include "Engine/World.h"
#include "EngineUtils.h"
#include "Materials/MaterialInterface.h"
#include "Misc/FileHelper.h"

void UTGGV024MaterialAuditSubsystem::OnWorldBeginPlay(UWorld& InWorld)
{
    Super::OnWorldBeginPlay(InWorld);

    if (!InWorld.IsGameWorld())
    {
        return;
    }

    InWorld.GetTimerManager().SetTimer(
        AuditTimer,
        this,
        &UTGGV024MaterialAuditSubsystem::RunAudit,
        2.0f,
        false);
}

void UTGGV024MaterialAuditSubsystem::RunAudit()
{
    const FString ReceiptPath =
        TEXT("C:/Users/mjaco/.tgg_master_final/betalab/candidates/R11_UNREAL_SOURCE_REPAIR/Config/TGG_V024_MATERIAL_AUDIT_RECEIPT.ini");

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
            TEXT("[TGGWorldV024MaterialAudit]\nOverallPass=false\nReason=NO_VEHICLE\n"),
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

    if (!Body || !Body->GetStaticMesh())
    {
        FFileHelper::SaveStringToFile(
            TEXT("[TGGWorldV024MaterialAudit]\nOverallPass=false\nReason=NO_BODY_MESH\n"),
            *ReceiptPath,
            FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM);
        return;
    }

    const UStaticMesh* Mesh = Body->GetStaticMesh();
    const TArray<FStaticMaterial>& StaticMaterials = Mesh->GetStaticMaterials();

    FString Lines;
    int32 AssignedCount = 0;

    for (int32 Index = 0; Index < StaticMaterials.Num(); ++Index)
    {
        const FStaticMaterial& Slot = StaticMaterials[Index];
        UMaterialInterface* Material = Body->GetMaterial(Index);

        if (Material)
        {
            ++AssignedCount;
        }

        Lines += FString::Printf(
            TEXT("Slot_%02d_Name=%s\n")
            TEXT("Slot_%02d_Material=%s\n"),
            Index,
            *Slot.MaterialSlotName.ToString(),
            Index,
            Material ? *Material->GetPathName() : TEXT("NONE"));
    }

    const bool bRealCoupe =
        Mesh->GetPathName().Contains(TEXT("/Game/TGG/Vehicles/Level01/SM_TGG_Player_TGG01_Coupe"));

    const bool bPass =
        bRealCoupe &&
        StaticMaterials.Num() == 8 &&
        AssignedCount == 8;

    const FString Receipt = FString::Printf(
        TEXT("[TGGWorldV024MaterialAudit]\n")
        TEXT("Schema=TGG_WORLD_V024_MATERIAL_AUDIT_V1\n")
        TEXT("OverallPass=%s\n")
        TEXT("RealCoupe=%s\n")
        TEXT("MeshPath=%s\n")
        TEXT("MaterialSlotCount=%d\n")
        TEXT("AssignedMaterialCount=%d\n")
        TEXT("InspectProcesses=false\n")
        TEXT("%s"),
        bPass ? TEXT("true") : TEXT("false"),
        bRealCoupe ? TEXT("true") : TEXT("false"),
        *Mesh->GetPathName(),
        StaticMaterials.Num(),
        AssignedCount,
        *Lines);

    FFileHelper::SaveStringToFile(
        Receipt,
        *ReceiptPath,
        FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM);
}
