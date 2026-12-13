#pragma once

#include "CoreMinimal.h"
#include "AIController.h"
#include "TGGNPCBehavior.generated.h"

UCLASS()
class TGGAISTUDIO_API TTGGNPCBehavior : public AAIController
{
    GENERATED_BODY()

public:
    TTGGNPCBehavior();

    virtual void Possess(APawn* Pawn) override;
    virtual void Unpossess() override;

    // Set NPC behavior type
    UFUNCTION(BlueprintCallable, Category="TGG|NPC")
    void SetBehaviorType(const FString& BehaviorType);

    // Get current behavior state
    UFUNCTION(BlueprintCallable, Category="TGG|NPC")
    FString GetCurrentBehavior() const;

    // Update NPC state
    UFUNCTION(BlueprintCallable, Category="TGG|NPC")
    void Update(float DeltaSeconds);

    // Request action from AI
    UFUNCTION(BlueprintCallable, Category="TGG|NPC")
    FString RequestAction(const FString& Action);

    // Set destination
    UFUNCTION(BlueprintCallable, Category="TGG|NPC")
    void SetDestination(const FVector& Dest);

    // Patrol point management
    UFUNCTION(BlueprintCallable, Category="TGG|NPC")
    void AddPatrolPoint(const FVector& Point);

    UFUNCTION(BlueprintCallable, Category="TGG|NPC")
    TArray<FVector> GetPatrolPoints() const;

private:
    FString CurrentBehavior;
    TArray<FVector> PatrolPoints;
    float Timer;

    // Behavior types
    FString IdleBehavior;
    FString WanderBehavior;
    FString ChaseBehavior;
    FString FleeBehavior;
};