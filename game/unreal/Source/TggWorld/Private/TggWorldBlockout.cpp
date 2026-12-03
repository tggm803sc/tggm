#include "TggWorldBlockout.h"
#include "Components/SceneComponent.h"
#include "Components/StaticMeshComponent.h"
#include "UObject/ConstructorHelpers.h"

ATggWorldBlockout::ATggWorldBlockout()
{
    PrimaryActorTick.bCanEverTick = false;
    USceneComponent* SceneRoot = CreateDefaultSubobject<USceneComponent>(TEXT("SceneRoot"));
    SetRootComponent(SceneRoot);
    static ConstructorHelpers::FObjectFinder<UStaticMesh> CubeMesh(TEXT("/Engine/BasicShapes/Cube.Cube"));
    if (!CubeMesh.Succeeded()) return;

    const auto AddBox = [this, &CubeMesh](const FName Name, const FVector Location, const FVector Scale)
    {
        UStaticMeshComponent* Piece = CreateDefaultSubobject<UStaticMeshComponent>(Name);
        Piece->SetupAttachment(GetRootComponent());
        Piece->SetStaticMesh(CubeMesh.Object);
        Piece->SetRelativeLocation(Location);
        Piece->SetRelativeScale3D(Scale);
        Piece->SetCollisionProfileName(TEXT("BlockAll"));
        Piece->SetMobility(EComponentMobility::Static);
    };

    // 1.3 km Harbor Row graybox: ground, main roads, service roads and landmarks.
    AddBox(TEXT("Ground_HarborRow"), FVector(0.0f, 0.0f, -60.0f), FVector(1300.0f, 1300.0f, 1.0f));
    AddBox(TEXT("Road_MainNorthSouth"), FVector(0.0f, 0.0f, 0.0f), FVector(45.0f, 1300.0f, 0.15f));
    AddBox(TEXT("Road_MainEastWest"), FVector(0.0f, 0.0f, 20.0f), FVector(1300.0f, 45.0f, 0.15f));
    AddBox(TEXT("Road_WestService"), FVector(-24000.0f, 0.0f, 20.0f), FVector(18.0f, 1300.0f, 0.15f));
    AddBox(TEXT("Road_EastService"), FVector(24000.0f, 0.0f, 20.0f), FVector(18.0f, 650.0f, 0.15f));
    AddBox(TEXT("Warehouse_NorthWest"), FVector(-33000.0f, 30000.0f, 2240.0f), FVector(85.0f, 65.0f, 45.0f));
    AddBox(TEXT("Warehouse_NorthEast"), FVector(33000.0f, 30000.0f, 2240.0f), FVector(85.0f, 65.0f, 45.0f));
    AddBox(TEXT("Warehouse_SouthWest"), FVector(-33000.0f, -30000.0f, 2240.0f), FVector(85.0f, 65.0f, 45.0f));
    AddBox(TEXT("Warehouse_SouthEast"), FVector(33000.0f, -30000.0f, 2240.0f), FVector(85.0f, 65.0f, 45.0f));
    AddBox(TEXT("Landmark_TGG_HQ"), FVector(0.0f, -47000.0f, 1740.0f), FVector(75.0f, 55.0f, 35.0f));
    AddBox(TEXT("Landmark_Studio808"), FVector(33000.0f, 0.0f, 1740.0f), FVector(55.0f, 45.0f, 35.0f));
    AddBox(TEXT("Landmark_TheVault"), FVector(-33000.0f, 0.0f, 2490.0f), FVector(65.0f, 65.0f, 50.0f));
}
