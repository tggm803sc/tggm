// TGG Game Creator Native Bridge V0.2 -- isolated, opt-in visual importer.
// No startup auto-run, no player teleport, no save-game modifications.
#include "CoreMinimal.h"
#include "HAL/IConsoleManager.h"
#include "Engine/World.h"
#include "Engine/StaticMesh.h"
#include "Engine/StaticMeshActor.h"
#include "Components/StaticMeshComponent.h"
#include "GameFramework/Pawn.h"
#include "Kismet/GameplayStatics.h"
#include "Json.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Materials/MaterialInterface.h"

namespace TGGCreatorBridge
{
struct FCreatorSpec
{
    FString Id = TEXT("tgg-world");
    FString Name = TEXT("TGG WORLD");
    FString Genre = TEXT("city");
    FString Dimension = TEXT("3D");
    FString Theme = TEXT("neon");
    int32 Speed = 7;
    int32 Goal = 10;
    int32 Coins = 14;
    int32 Hazards = 12;
    int32 WorldSize = 46;
};

static TArray<TWeakObjectPtr<AActor>> PreviewActors;
static FString LastImportState = TEXT("NOT_LOADED");
static FString LastImportPath;
static FCreatorSpec LastSpec;

static FString ImportPath()
{
    return FPaths::Combine(FPaths::ProjectSavedDir(), TEXT("TGGGameCreator"), TEXT("active.tgg-game.json"));
}

static FLinearColor ChooseGround(const FString& Theme)
{
    if (Theme == TEXT("daylight")) return FLinearColor(.18f, .45f, .29f);
    if (Theme == TEXT("forest"))   return FLinearColor(.07f, .27f, .13f);
    if (Theme == TEXT("sunset"))   return FLinearColor(.32f, .18f, .23f);
    if (Theme == TEXT("space"))    return FLinearColor(.05f, .08f, .21f);
    return FLinearColor(.035f, .065f, .13f);
}
static FLinearColor ChooseBuilding(const FString& Theme)
{
    if (Theme == TEXT("daylight")) return FLinearColor(.7f, .67f, .57f);
    if (Theme == TEXT("forest")) return FLinearColor(.2f, .39f, .22f);
    if (Theme == TEXT("sunset")) return FLinearColor(.55f, .25f, .39f);
    if (Theme == TEXT("space")) return FLinearColor(.2f, .2f, .48f);
    return FLinearColor(.07f, .12f, .33f);
}
static bool ReadProject(FCreatorSpec& Spec)
{
    FString Json;
    LastImportPath = ImportPath();
    if (!FFileHelper::LoadFileToString(Json, *LastImportPath))
    {
        LastImportState = TEXT("DEFAULT_PRESET_NO_JSON");
        Spec = FCreatorSpec();
        UE_LOG(LogTemp, Warning, TEXT("TGG_CREATOR_JSON_NOT_FOUND: %s; using safe default preset"), *LastImportPath);
        return true;
    }
    if (Json.Len() > 100000)
    {
        LastImportState = TEXT("REJECTED_OVERSIZE");
        UE_LOG(LogTemp, Error, TEXT("TGG_CREATOR_JSON_REJECTED: input over 100KB"));
        return false;
    }
    TSharedPtr<FJsonObject> Root;
    if (!FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(Json), Root) || !Root.IsValid())
    {
        LastImportState = TEXT("REJECTED_INVALID_JSON");
        UE_LOG(LogTemp, Error, TEXT("TGG_CREATOR_JSON_REJECTED: unreadable JSON"));
        return false;
    }
    const TSharedPtr<FJsonObject>* ProjectField = nullptr;
    if (!Root->TryGetObjectField(TEXT("project"), ProjectField) || !ProjectField || !ProjectField->IsValid())
    {
        LastImportState = TEXT("REJECTED_MISSING_PROJECT");
        UE_LOG(LogTemp, Error, TEXT("TGG_CREATOR_JSON_REJECTED: missing exported project object"));
        return false;
    }
    FString Format;
    if (!Root->TryGetStringField(TEXT("format"), Format) || Format != TEXT("TGGGameCreator-v1"))
    {
        LastImportState = TEXT("REJECTED_FORMAT");
        UE_LOG(LogTemp, Error, TEXT("TGG_CREATOR_JSON_REJECTED: expected TGGGameCreator-v1 format"));
        return false;
    }
    const TSharedPtr<FJsonObject>& Data = *ProjectField;
    FCreatorSpec Candidate;
    Data->TryGetStringField(TEXT("id"), Candidate.Id);
    Data->TryGetStringField(TEXT("name"), Candidate.Name);
    Data->TryGetStringField(TEXT("genre"), Candidate.Genre);
    Data->TryGetStringField(TEXT("dimension"), Candidate.Dimension);
    Data->TryGetStringField(TEXT("theme"), Candidate.Theme);
    auto ReadInt = [&Data](const TCHAR* Key, int32 DefaultValue, int32 MinValue, int32 MaxValue)
    {
        double Value = DefaultValue;
        Data->TryGetNumberField(Key, Value);
        if (!FMath::IsFinite(Value)) Value = DefaultValue;
        return FMath::Clamp(FMath::RoundToInt(Value), MinValue, MaxValue);
    };
    Candidate.Speed = ReadInt(TEXT("speed"), 7, 2, 14);
    Candidate.Goal = ReadInt(TEXT("targetScore"), 10, 3, 50);
    Candidate.Coins = ReadInt(TEXT("collectibleCount"), 14, Candidate.Goal, 55);
    Candidate.Hazards = ReadInt(TEXT("obstacleCount"), 12, 0, 45);
    Candidate.WorldSize = ReadInt(TEXT("worldSize"), 46, 28, 80);
    if (Candidate.Name.IsEmpty() || Candidate.Name.Len() > 70 ||
       !(Candidate.Genre == TEXT("city") || Candidate.Genre == TEXT("runner") || Candidate.Genre == TEXT("arena") || Candidate.Genre == TEXT("platformer")) ||
       !(Candidate.Dimension == TEXT("2D") || Candidate.Dimension == TEXT("3D")) ||
       !(Candidate.Theme == TEXT("neon") || Candidate.Theme == TEXT("daylight") || Candidate.Theme == TEXT("forest") || Candidate.Theme == TEXT("sunset") || Candidate.Theme == TEXT("space")))
    {
        LastImportState = TEXT("REJECTED_INVALID_FIELDS");
        UE_LOG(LogTemp, Error, TEXT("TGG_CREATOR_JSON_REJECTED: invalid game type, name, dimension or theme"));
        return false;
    }
    Spec = Candidate;
    LastImportState = TEXT("JSON_VALIDATED");
    UE_LOG(LogTemp, Display, TEXT("TGG_CREATOR_JSON_IMPORT_PASS: %s, %s, %s, coins=%d hazards=%d"), *Spec.Name, *Spec.Genre, *Spec.Theme, Spec.Coins, Spec.Hazards);
    return true;
}

static void Clear(UWorld* World)
{
    int32 Count = 0;
    for (TWeakObjectPtr<AActor>& Ref : PreviewActors)
    {
        if (AActor* Actor = Ref.Get())
        {
            if (Actor->ActorHasTag(TEXT("TGG_CREATOR_PREVIEW")) && (!World || Actor->GetWorld() == World))
            {
                Actor->Destroy();
                ++Count;
            }
        }
    }
    PreviewActors.Empty();
    UE_LOG(LogTemp, Display, TEXT("TGG_CREATOR_CLEAR_PASS: %d tagged preview actors removed"), Count);
}
static void Preview(UWorld* World)
{
    if (!World || !World->IsGameWorld())
    {
        UE_LOG(LogTemp, Error, TEXT("TGG_CREATOR_BLOCKED: no game world"));
        return;
    }
    FCreatorSpec Spec;
    if (!ReadProject(Spec)) return;
    UStaticMesh* Cube = LoadObject<UStaticMesh>(nullptr, TEXT("/Engine/BasicShapes/Cube.Cube"));
    UStaticMesh* Sphere = LoadObject<UStaticMesh>(nullptr, TEXT("/Engine/BasicShapes/Sphere.Sphere"));
    UMaterialInterface* Basic = LoadObject<UMaterialInterface>(nullptr, TEXT("/Engine/BasicShapes/BasicShapeMaterial.BasicShapeMaterial"));
    if (!Cube || !Sphere)
    {
        UE_LOG(LogTemp, Error, TEXT("TGG_CREATOR_BLOCKED: built-in engine meshes unavailable"));
        return;
    }
    Clear(World);
    const APawn* Player = UGameplayStatics::GetPlayerPawn(World, 0);
    // Separate from the active mission region; never move the user's Pawn or alter saves.
    const FVector Base = Player ? Player->GetActorLocation() + FVector(15000.f, 0.f, 0.f)
                                : FVector(15000.f, 0.f, 0.f);
    FRandomStream Random(GetTypeHash(Spec.Id));
    auto Spawn = [&](UStaticMesh* Mesh, const FVector& Offset, const FVector& Scale, const FLinearColor& Color)
    {
        FActorSpawnParameters Params;
        Params.SpawnCollisionHandlingOverride = ESpawnActorCollisionHandlingMethod::AlwaysSpawn;
        AStaticMeshActor* Actor = World->SpawnActor<AStaticMeshActor>(AStaticMeshActor::StaticClass(), Base+Offset, FRotator::ZeroRotator, Params);
        if (!Actor) return;
        UStaticMeshComponent* Component = Actor->GetStaticMeshComponent();
        Component->SetMobility(EComponentMobility::Movable);
        Component->SetStaticMesh(Mesh);
        Component->SetCollisionEnabled(ECollisionEnabled::NoCollision);
        Actor->SetActorScale3D(Scale);
        Actor->Tags.Add(TEXT("TGG_CREATOR_PREVIEW"));
        if (Basic)
        {
            if (UMaterialInstanceDynamic* Dyn = UMaterialInstanceDynamic::Create(Basic, Actor))
            {
                Dyn->SetVectorParameterValue(TEXT("Color"), Color);
                Component->SetMaterial(0, Dyn);
            }
        }
        PreviewActors.Add(Actor);
    };
    const float Size = static_cast<float>(Spec.WorldSize);
    Spawn(Cube, FVector(0, 0, -30), FVector(Size, Size, .5f), ChooseGround(Spec.Theme));
    for (int32 Road = -16; Road <= 16; Road += 8)
    {
        if (FMath::Abs(Road) >= Size / 2.f) continue;
        Spawn(Cube, FVector(Road*100.f,0,3), FVector(4.f,Size,.06f), FLinearColor(.07f,.08f,.13f));
        Spawn(Cube, FVector(0,Road*100.f,5), FVector(Size,4.f,.06f), FLinearColor(.07f,.08f,.13f));
    }
    // The building footprints sit between roads, not on the playable lanes.
    const FLinearColor Buildings = ChooseBuilding(Spec.Theme);
    for (int32 X=-12; X<=12; X+=8)
    for (int32 Y=-12; Y<=12; Y+=8)
    {
        if (FMath::Abs(X)+2.f >= Size / 2.f || FMath::Abs(Y)+2.f >= Size/2.f) continue;
        const float Height = Random.FRandRange(3.5f, 13.f);
        Spawn(Cube, FVector(X*100.f,Y*100.f,Height*50.f), FVector(3.f,3.f,Height), Buildings);
    }
    // Tokens and hazards are visual gameplay placeholders until the runtime QA gate is passed.
    for (int32 I=0; I<Spec.Coins; ++I)
    {
        const int32 Lane = Random.RandRange(-2,2)*8;
        const float Offset = Random.FRandRange(-Size*.38f, Size*.38f);
        const float X = I%2==0 ? float(Lane) : Offset;
        const float Y = I%2==0 ? Offset : float(Lane);
        Spawn(Sphere, FVector(X*100.f,Y*100.f,145.f), FVector(.55f), FLinearColor(1.f,.65f,.02f));
    }
    for (int32 I=0; I<Spec.Hazards; ++I)
    {
        const int32 Lane = Random.RandRange(-2,2)*8;
        const float Offset = Random.FRandRange(-Size*.38f, Size*.38f);
        const float X = I%2==0 ? float(Lane) : Offset;
        const float Y = I%2==0 ? Offset : float(Lane);
        if (FMath::Abs(X)<3.f && FMath::Abs(Y)<3.f) continue;
        Spawn(Cube, FVector(X*100.f,Y*100.f,80.f), FVector(.8f,.8f,1.5f), FLinearColor(.85f,.08f,.18f));
    }
    LastSpec = Spec;
    UE_LOG(LogTemp, Display, TEXT("TGG_CREATOR_PREVIEW_BUILT: %s actors=%d origin=%s; visual-only no gameplay receipt"),
        *Spec.Name, PreviewActors.Num(), *Base.ToString());
}
static void Status(UWorld* World)
{
    UE_LOG(LogTemp, Display, TEXT("TGG_CREATOR_STATUS: project=%s import=%s input=%s actors=%d gameworld=%s gameplay=UNVERIFIED saves=UNTOUCHED"),
       *LastSpec.Name, *LastImportState, *LastImportPath, PreviewActors.Num(), World && World->IsGameWorld() ? TEXT("TRUE") : TEXT("FALSE"));
}
static FAutoConsoleCommandWithWorld PreviewCommand(TEXT("TGG.Creator.Preview"), TEXT("Import and preview a TGGGameCreator-v1 game in a separate, non-colliding scene"), FConsoleCommandWithWorldDelegate::CreateStatic(&Preview));
static FAutoConsoleCommandWithWorld ClearCommand(TEXT("TGG.Creator.Clear"), TEXT("Remove only actors generated by this Game Creator bridge"), FConsoleCommandWithWorldDelegate::CreateStatic(&Clear));
static FAutoConsoleCommandWithWorld StatusCommand(TEXT("TGG.Creator.Status"), TEXT("Show current Creator bridge import and preview state"), FConsoleCommandWithWorldDelegate::CreateStatic(&Status));
}