#include "TGGNiagaraGenerator.h"
#include "NiagaraComponent.h"
#include "NiagaraFunctionLibrary.h"
#include "Kismet/KismetMathLibrary.h"

TTGGaNiagaraGenerator::TTGGaNiagaraGenerator()
{
}

// Static factory
TTGGaNiagaraGenerator* TTGGaNiagaraGenerator::GenerateEffect(const FEffectParams& Params)
{
    TTGGaNiagaraGenerator* Gen = NewObject<TTGGaNiagaraGenerator>();
    Gen->Params = Params;
    Gen->AddToRoot();
    Gen->Activate();
    return Gen;
}

void TTGGaNiagaraGenerator::Activate()
{
    UE_LOG(LogTemp, Log, TEXT("Generating Niagara effect: %s at %s"), *Params.EffectType, *Params.Location.ToString());

    // Create Niagara component
    UNiagaraComponent* Niagara = UNiagaraFunctionLibrary::SpawnSystemAtLocation(
        GetWorld(),
        nullptr, // Will be set based on effect type
        Params.Location,
        FRotator::ZeroRotator);

    if (Niagara)
    {
        // Set parameters based on effect type
        if (Params.EffectType == TEXT("explosion"))
        {
            Niagara->SetFloatParameterByName(FName(TEXT("Duration")), Params.Duration);
            Niagara->SetVectorParameterByName(FName(TEXT("PrimaryColor")), FLinearColor(Params.PrimaryColor));
            Niagara->SetVectorParameterByName(FName(TEXT("SecondaryColor")), FLinearColor(Params.SecondaryColor));
        }
        else if (Params.EffectType == TEXT("fire"))
        {
            Niagara->SetFloatParameterByName(FName(TEXT("LifeLength")), Params.Duration);
            Niagara->SetVectorParameterByName(FName(TEXT("Color")), FLinearColor(Params.PrimaryColor));
        }
        else if (Params.EffectType == TEXT("smoke"))
        {
            Niagara->SetFloatParameterByName(FName(TEXT("Duration")), Params.Duration);
            Niagara->SetVectorParameterByName(FName(TEXT("InitialSize")), Params.Scale);
        }

        // Store and notify
        GeneratedComponent = Niagara;
        OnGenerated.Broadcast(Niagara);
        UE_LOG(LogTemp, Log, TEXT("Niagara effect spawned: %s"), *Params.EffectType);
    }
    else
    {
        OnError.Broadcast(FString(TEXT("Failed to spawn Niagara system")));
    }

    RemoveFromRoot();
}

void TTGGaNiagaraGenerator::ApplyToComponent(UNiagaraComponent* Component)
{
    if (GeneratedComponent && Component)
    {
        // Re-apply parameters
        Component->SetScalarParameterByName(FName(TEXT("Duration")), Params.Duration);
        // Additional parameter setup...
    }
}

UNiagaraSystem* TTGGaNiagaraGenerator::CreateEffectSystem()
{
    // Placeholder: would load or create a Niagara system asset
    return nullptr;
}