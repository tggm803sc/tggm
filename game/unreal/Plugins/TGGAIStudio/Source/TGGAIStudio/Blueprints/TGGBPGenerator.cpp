#include "TGGBPGenerator.h"
#include "Kismet/BlueprintEditorUtils.h"
#include "Kismet/KismetInternationalizationLibrary.h"
#include "UObject/Object.h"
#include "UObject/ConstructorHelpers.h"
#include "Blueprint/BlueprintClassFactory.h"
#include "Components/Component.h"
#include "Components/SceneComponent.h"
#include "GameFramework/Actor.h"
#include "GameFramework/Character.h"

UTGGBPGenerator::UTGGBPGenerator()
{
    PrimaryGroup = FName(TEXT("TGGBlueprints"));
}

UTGGBPGenerator* UTGGBPGenerator::GenerateBP(const FString& BPName, const FString& ParentClass, const TArray<FString>& Features)
{
    UTGGBPGenerator* Action = NewObject<UTGGBPGenerator>();
    Action->BPName = BPName;
    Action->ParentClass = ParentClass;
    Action->Features = Features;
    Action->AddToRoot();
    Action->Activate();
    return Action;
}

void UTGGBPGenerator::Activate()
{
    UE_LOG(LogTemp, Log, TEXT("Generating Blueprint: %s from %s"), *BPName, *ParentClass);

    // Determine the parent class
    TSubclassOf<AActor> ParentCls;
    if (ParentClass == TEXT("Character")) ParentCls = ACharacter::StaticClass();
    else if (ParentClass == TEXT("Actor")) ParentCls = AActor::StaticClass();
    else if (ParentClass == TEXT("Pawn")) ParentCls = APawn::StaticClass();
    else ParentCls = AActor::StaticClass();

    // Create a new Blueprint class
    UClass* NewBP = UBlueprint::StaticClass();

    // In a real implementation, we would use FBlueprintEditorUtils or the asset tools
    // to create a proper .uasset Blueprint file
    // For now, we'll create a basic object and emit a warning

    FString Message = FString::Printf(
        TEXT("BPG: Blueprint generation requested for %s (parent: %s)"),
        *BPName, *ParentClass);

    OnGenerated.Broadcast(Message);

    // Mark for deletion (we're just simulating)
    RemoveFromRoot();
}

void UTGGBPGenerator::Regenerate()
{
    UE_LOG(LogTemp, Log, TEXT("Regenerating Blueprint: %s"), *BPName);
    // Would reload and re-compile the Blueprint
}

void UTGGBPGenerator::EditBP(const FString& BPPath, const TArray<FString>& Edits)
{
    UE_LOG(LogTemp, Log, TEXT("Editing Blueprint: %s with %d edits"), *BPPath, Edits.Num());
    for (const FString& Edit : Edits)
    {
        UE_LOG(LogTemp, Log, TEXT("  Edit: %s"), *Edit);
    }
    OnError.Broadcast(FString(TEXT("Blueprint editing not fully implemented in this demo")));
}