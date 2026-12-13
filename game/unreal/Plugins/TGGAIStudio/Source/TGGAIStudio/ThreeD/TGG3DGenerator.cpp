#include "TGG3DGenerator.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/StaticMesh.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Engine/Engine.h"
#include "Kismet/KismetMathLibrary.h"

UTGGAI3DGenerator::UTGGAI3DGenerator()
{
}

UTGGAI3DGenerator* UTGGAI3DGenerator::GenerateObject(const F3DObjectParams& Params)
{
    UTGGAI3DGenerator* Gen = NewObject<UTGGAI3DGenerator>();
    Gen->Params = Params;
    Gen->AddToRoot();
    Gen->Activate();
    return Gen;
}

void UTGGAI3DGenerator::Activate()
{
    UE_LOG(LogTemp, Log, TEXT("Generating 3D object: %s at %s"), *Params.ObjectType, *Params.Position.ToString());

    // Create a new Actor to hold the component
    AActor* NewActor = NewObject<AActor>();
    NewActor->SetActorLabel(FName(*Params.ObjectType));
    NewActor->SetActorLocation(Params.Position);
    NewActor->SetActorRotation(Params.Rotation);

    // Create mesh component
    UStaticMeshComponent* Mesh = NewObject<UStaticMeshComponent>(NewActor, FName(TEXT("Mesh")));
    Mesh->SetupAttachment(RootComponent);
    NewActor->RootComponent = Mesh;

    // Generate geometry based on type
    if (Params.ObjectType == TEXT("cube"))
    {
        // Create a procedural cube mesh
        // In a full implementation, would use CreateDynamicMesh or import
        Mesh->SetStaticMesh(LoadObject<UStaticMesh*>(nullptr, TEXT("/Engine/BasicShapes/Cube.Cube")));
    }
    else if (Params.ObjectType == TEXT("sphere"))
    {
        Mesh->SetStaticMesh(LoadObject<UStaticMesh*>(nullptr, TEXT("/Engine/BasicShapes/Sphere.Sphere")));
    }
    else if (Params.ObjectType == TEXT("capsule"))
    {
        Mesh->SetStaticMesh(LoadObject<UStaticMesh*>(nullptr, TEXT("/Engine/BasicShapes/Capsule.Capsule")));
    }
    else if (Params.ObjectType == TEXT("plane"))
    {
        Mesh->SetStaticMesh(LoadObject<UStaticMesh*>(nullptr, TEXT("/Engine/BasicShapes/Plane.Plane")));
    }
    else if (Params.ObjectType == TEXT("cylinder"))
    {
        Mesh->SetStaticMesh(LoadObject<UStaticMesh*>(nullptr, TEXT("/Engine/BasicShapes/Cylinder.Cylinder")));
    }

    // Apply material if specified
    if (!Params.Material.IsEmpty())
    {
        UMaterialInterface* Mat = LoadObject<UMaterialInterface*>(nullptr, *Params.Material);
        if (Mat)
        {
            Mesh->SetMaterial(0, Mat);
        }
    }

    // Set relative location/rotation
    Mesh->SetRelativeLocation(FVector::ZeroVector);
    Mesh->SetRelativeRotation(FRotator::ZeroRotator);

    // Register the actor
    NewActor->RegisterComponent();

    // Notify
    FString Msg = FString::Printf(TEXT("3D object generated: %s"), *Params.ObjectType);
    OnGenerated.Broadcast(Msg);

    UE_LOG(LogTemp, Log, TEXT("%s"), *Msg);

    RemoveFromRoot();
}

void UTGGAI3DGenerator::GenerateScene(const TArray<F3DObjectParams>& Objects)
{
    for (const F3DObjectParams& P : Objects)
    {
        GenerateObject(P);
    }
}

UStaticMeshComponent* UTGGAI3DGenerator::CreateMeshComponent(const F3DObjectParams& P)
{
    // Placeholder - actual implementation would create and return a UStaticMeshComponent
    return nullptr;
}

UMaterialInstanceDynamic* UTGGAI3DGenerator::CreateDynamicMaterial(const FString& MatName)
{
    // Placeholder - actual implementation would create and return a dynamic material
    return nullptr;
}