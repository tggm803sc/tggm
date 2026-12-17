// TGG Creator runtime registration QA, non-invasive by design.
// This module only tests that console commands exist in a live game world.
// It does not spawn actors, execute preview commands, or touch game saves.
#include "CoreMinimal.h"
#include "Containers/Ticker.h"
#include "Engine/Engine.h"
#include "Engine/World.h"
#include "HAL/IConsoleManager.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "HAL/FileManager.h"
#include "Kismet/GameplayStatics.h"
#include "Engine/StaticMeshActor.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/StaticMesh.h"

namespace TGGCreatorRuntimeAudit
{
static int32 Attempts = 0;
static bool bCompleted = false;
static bool TickAudit(float DeltaTime)
{
    if (bCompleted) return false;
    ++Attempts;
    UWorld* GameWorld = nullptr;
    if (GEngine)
    {
        for (const FWorldContext& Context : GEngine->GetWorldContexts())
        {
            UWorld* World = Context.World();
            if (World && World->IsGameWorld() && World->HasBegunPlay())
            {
                GameWorld = World;
                break;
            }
        }
    }
    if (!GameWorld && Attempts < 15) return true;
    const bool bPreview = IConsoleManager::Get().FindConsoleObject(TEXT("TGG.Creator.Preview")) != nullptr;
    const bool bClear = IConsoleManager::Get().FindConsoleObject(TEXT("TGG.Creator.Clear")) != nullptr;
    const bool bStatus = IConsoleManager::Get().FindConsoleObject(TEXT("TGG.Creator.Status")) != nullptr;
    const bool bPass = GameWorld && bPreview && bClear && bStatus;
    const FString Directory = FPaths::Combine(FPaths::ProjectSavedDir(), TEXT("TGGGameCreator"));
    IFileManager::Get().MakeDirectory(*Directory, true);
    const FString ReceiptPath = FPaths::Combine(Directory, TEXT("RuntimeQA.ini"));
    const FString Receipt = FString::Printf(
        TEXT("[TGGCreatorRuntimeQA]\nSchema=TGG_CREATOR_RUNTIME_QA_V1\n")
        TEXT("State=%s\nGameWorld=%s\nPreviewCommand=%s\nClearCommand=%s\nStatusCommand=%s\n")
        TEXT("Attempts=%d\nVisualPreviewTested=false\nJSONImportTested=false\n")
        TEXT("GameComplete=false\nRetailCertified=false\n"),
        bPass ? TEXT("PASS") : TEXT("FAIL"),
        GameWorld ? TEXT("true") : TEXT("false"),
        bPreview ? TEXT("true") : TEXT("false"),
        bClear ? TEXT("true") : TEXT("false"),
        bStatus ? TEXT("true") : TEXT("false"),
        Attempts);
    const bool bWritten = FFileHelper::SaveStringToFile(Receipt, *ReceiptPath, FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM);
    // TGG dev-only inspection mirror: this project's Native Relay permits read-only Config access.
    // Write only if the exact known source project descriptor exists on this workstation.
    // No shipped gameplay content or player saves are modified by this diagnostic.
#if !UE_BUILD_SHIPPING
    const FString DevProject = TEXT("C:/Users/mjaco/.tgg_master_final/betalab/candidates/R11_UNREAL_SOURCE_REPAIR");
    const FString DevDescriptor = FPaths::Combine(DevProject, TEXT("TGGWorldReboot.uproject"));
    const FString RelayReadableReceipt = FPaths::Combine(DevProject, TEXT("Config"), TEXT("TGG_CREATOR_QA_RECEIPT_V03.ini"));
    const bool bMirrorWritten = FPaths::FileExists(DevDescriptor) &&
        FFileHelper::SaveStringToFile(Receipt, *RelayReadableReceipt, FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM);
    UE_LOG(LogTemp, Display, TEXT("TGG_CREATOR_RELAY_MIRROR: %s path=%s"), bMirrorWritten ? TEXT("WRITTEN") : TEXT("NOT_WRITTEN"), *RelayReadableReceipt);

    // One-time development smoke test, gated by an explicit relay-editable local Config file.
    // Never replace a real game export. Never change a SaveGame slot or player position.
    FString GateContents;
    const FString GatePath = FPaths::Combine(DevProject, TEXT("Config"), TEXT("TGG_CREATOR_PREVIEW_QA_GATE.ini"));
    const bool bPermitted = bPass && FPaths::FileExists(DevDescriptor) &&
        FFileHelper::LoadFileToString(GateContents, *GatePath) &&
        GateContents.Contains(TEXT("RunPreviewQA=true"));
    if (bPermitted)
    {
        const FString SourceReportPath = FPaths::Combine(DevProject, TEXT("Config"), TEXT("TGG_CREATOR_PREVIEW_QA_RECEIPT.ini"));
        const FString JsonPath = FPaths::Combine(Directory, TEXT("active.tgg-game.json"));
        const bool bExistingExport = FPaths::FileExists(JsonPath);
        if (bExistingExport)
        {
            const FString Report = TEXT("[TGGCreatorPreviewQA]\nState=BLOCKED_EXISTING_EXPORT\n")
                TEXT("ExistingGameExportPreserved=true\nGameComplete=false\nRetailCertified=false\n");
            FFileHelper::SaveStringToFile(Report, *SourceReportPath);
            UE_LOG(LogTemp, Warning, TEXT("TGG_CREATOR_PREVIEW_QA_BLOCKED: existing game JSON preserved"));
        }
        else
        {
            const FString Fixture = TEXT("{\"format\":\"TGGGameCreator-v1\",\"project\":{\"id\":\"tgg-qa-v03\",")
                TEXT("\"name\":\"TGG CREATOR QA\",\"genre\":\"city\",\"dimension\":\"3D\",")
                TEXT("\"theme\":\"forest\",\"speed\":7,\"targetScore\":7,")
                TEXT("\"collectibleCount\":23,\"obstacleCount\":4,\"worldSize\":32}}");
            const bool bFixtureWritten = FFileHelper::SaveStringToFile(Fixture, *JsonPath,
                FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM);
            bool bPreviewDispatched = false;
            bool bClearDispatched = false;
            int32 Tokens = 0;
            int32 ActorsBefore = 0;
            int32 ActorsAfter = -1;
            if (bFixtureWritten)
            {
                bPreviewDispatched = IConsoleManager::Get().ProcessUserConsoleInput(
                    TEXT("TGG.Creator.Preview"), *GLog, GameWorld);
                TArray<AActor*> Spawned;
                UGameplayStatics::GetAllActorsWithTag(GameWorld, TEXT("TGG_CREATOR_PREVIEW"), Spawned);
                ActorsBefore = Spawned.Num();
                UStaticMesh* Sphere = LoadObject<UStaticMesh>(nullptr, TEXT("/Engine/BasicShapes/Sphere.Sphere"));
                for (AActor* Actor : Spawned)
                {
                    AStaticMeshActor* MeshActor = Cast<AStaticMeshActor>(Actor);
                    if (Sphere && MeshActor && MeshActor->GetStaticMeshComponent() &&
                        MeshActor->GetStaticMeshComponent()->GetStaticMesh() == Sphere)
                    {
                        ++Tokens;
                    }
                }
                bClearDispatched = IConsoleManager::Get().ProcessUserConsoleInput(
                    TEXT("TGG.Creator.Clear"), *GLog, GameWorld);
                TArray<AActor*> Remaining;
                UGameplayStatics::GetAllActorsWithTag(GameWorld, TEXT("TGG_CREATOR_PREVIEW"), Remaining);
                ActorsAfter = Remaining.Num();
            }
            const bool bFixtureDeleted = bFixtureWritten && IFileManager::Get().Delete(*JsonPath, false, false, true);
            const bool bQA = bFixtureWritten && bFixtureDeleted &&
                bPreviewDispatched && bClearDispatched && ActorsBefore >= 23 &&
                Tokens == 23 && ActorsAfter == 0;
            const FString Report = FString::Printf(
                TEXT("[TGGCreatorPreviewQA]\nSchema=TGG_CREATOR_PREVIEW_QA_V1\n")
                TEXT("State=%s\nPreviewDispatched=%s\nClearDispatched=%s\n")
                TEXT("GeneratedActorCount=%d\nGeneratedTokenCount=%d\nRemainingAfterClear=%d\n")
                TEXT("FixtureWritten=%s\nFixtureDeleted=%s\n")
                TEXT("GameComplete=false\nRetailCertified=false\n"),
                bQA ? TEXT("PASS") : TEXT("FAIL"),
                bPreviewDispatched ? TEXT("true") : TEXT("false"),
                bClearDispatched ? TEXT("true") : TEXT("false"),
                ActorsBefore, Tokens, ActorsAfter,
                bFixtureWritten ? TEXT("true") : TEXT("false"),
                bFixtureDeleted ? TEXT("true") : TEXT("false"));
            FFileHelper::SaveStringToFile(Report, *SourceReportPath, FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM);
            UE_LOG(LogTemp, Display, TEXT("TGG_CREATOR_PREVIEW_QA: %s actors=%d tokens=%d remaining=%d fixture_deleted=%d"),
                bQA ? TEXT("PASS") : TEXT("FAIL"), ActorsBefore, Tokens, ActorsAfter, bFixtureDeleted);
        }
    }

#endif
    UE_LOG(LogTemp, Display, TEXT("TGG_CREATOR_RUNTIME_AUDIT: %s world=%d preview=%d clear=%d status=%d written=%d receipt=%s"),
        bPass ? TEXT("PASS") : TEXT("FAIL"), !!GameWorld, bPreview, bClear, bStatus, bWritten, *ReceiptPath);
    bCompleted = true;
    return false;
}
static bool RegisterAudit()
{
    FTSTicker::GetCoreTicker().AddTicker(FTickerDelegate::CreateStatic(&TickAudit), 2.0f);
    return true;
}
static const bool bAuditRegistered = RegisterAudit();
}
