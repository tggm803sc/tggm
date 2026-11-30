#include "TggWorldGameMode.h"
#include "TggWorldBlockout.h"
#include "TggWorldPlayerCharacter.h"
#include "TggWorldPlayerController.h"
#include "Engine/World.h"
#include "GameFramework/PlayerStart.h"

ATggWorldGameMode::ATggWorldGameMode()
{
    DefaultPawnClass = ATggWorldPlayerCharacter::StaticClass();
    PlayerControllerClass = ATggWorldPlayerController::StaticClass();
}
void ATggWorldGameMode::InitGame(const FString& MapName, const FString& Options, FString& ErrorMessage)
{
    Super::InitGame(MapName, Options, ErrorMessage);
    if (!GetWorld()) return;
    GetWorld()->SpawnActor<ATggWorldBlockout>();
    FActorSpawnParameters SpawnParameters;
    SpawnParameters.SpawnCollisionHandlingOverride = ESpawnActorCollisionHandlingMethod::AlwaysSpawn;
    GetWorld()->SpawnActor<APlayerStart>(
        APlayerStart::StaticClass(),
        FTransform(FRotator(0.0f, 90.0f, 0.0f), FVector(0.0f, -42000.0f, 1500.0f)),
        SpawnParameters
    );
}
