#pragma once
#include "CoreMinimal.h"
#include "Components/ActorComponent.h"
#include "DashComponent.generated.h"

class ACharacter;

UCLASS(ClassGroup=(Custom), meta=(BlueprintSpawnableComponent))
class MULTIPLAYERFRAMEWORK_API UDashComponent : public UActorComponent
{
    GENERATED_BODY()
public:
    UDashComponent();
    virtual void GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& OutLifetimeProps) const override;
    UFUNCTION(BlueprintCallable, Category="Movement") void InitiateDodge(const FVector& ChosenDirection);
    FORCEINLINE bool IsCurrentlyInvulnerable() const { return bIsInvulnerable; }
#if !UE_BUILD_SHIPPING
    bool TGG_TestCanServerDash(const FVector& Direction) const { return CanServerDash(Direction); }
    float TGG_TestLastServerDashTime() const { return LastServerDashTime; }
#endif

protected:
    virtual void BeginPlay() override;
    UPROPERTY(EditAnywhere, Category="Movement") float DashImpulseForce = 2200.0f;
    UPROPERTY(EditAnywhere, Category="Movement") float DashCooldownDuration = 1.5f;
    UPROPERTY(EditAnywhere, Category="Movement") float InvulnerabilityDuration = 0.35f;
    UPROPERTY(Replicated, BlueprintReadOnly, Category="Movement") bool bIsInvulnerable = false;

private:
    UPROPERTY() ACharacter* OwningCharacter = nullptr;
    float LastServerDashTime = -1000.0f;
    UFUNCTION(Server, Reliable) void Server_RequestDodge(FVector_NetQuantizeNormal Direction);
    bool CanServerDash(const FVector& Direction) const;
    void ExecuteServerDash(const FVector& Direction);
    void TerminateInvulnerability();
    FTimerHandle InvulnerabilityTimerHandle;
};
