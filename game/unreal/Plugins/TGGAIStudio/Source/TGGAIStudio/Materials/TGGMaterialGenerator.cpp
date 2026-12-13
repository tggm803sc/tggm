#include "TGGMaterialGenerator.h"
#include "Materials/Material.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Materials/MaterialExpressionConstant.h"
#include "Materials/MaterialExpressionMultiply.h"
#include "Materials/MaterialExpressionAdd.h"
#include "Materials/MaterialExpressionScalarParameter.h"
#include "Materials/MaterialVectorParameter.h"
#include "Engine/StaticMesh.h"
#include "Components/MeshComponent.h"

TTGGMaterialGenerator::TTGGMaterialGenerator()
{
}

TTGGMaterialGenerator* TTGGMaterialGenerator::GenerateMaterial(const FMaterialSpec& Spec)
{
    TTGGMaterialGenerator* Gen = NewObject<TTGGMaterialGenerator>();
    Gen->Spec = Spec;
    Gen->AddToRoot();
    Gen->Activate();
    return Gen;
}

void TTGGMaterialGenerator::Activate()
{
    UE_LOG(LogTemp, Log, TEXT("Generating material: %s"), *Spec.Name);

    UMaterialInstanceDynamic* Mat = CreateCustomMaterial();
    if (Mat)
    {
        // Set base color
        FScalarParameterValue params[4];
        params[0] = FScalarParameterValue(Spec.BaseColor.R);
        params[1] = FScalarParameterValue(Spec.BaseColor.G);
        params[2] = FScalarParameterValue(Spec.BaseColor.B);
        params[3] = FScalarParameterValue(Spec.BaseColor.A);
        Mat->SetVectorParameterValue(TEXT("BaseColor"), Spec.BaseColor);

        // Set emission
        Mat->SetVectorParameterValue(TEXT("Emission"), Spec.Emission);

        // Set roughness
        Mat->SetScalarParameterValue(TEXT("Roughness"), Spec.Roughness.X);

        // Set metallic
        Mat->SetScalarParameterValue(TEXT("Metallic"), Spec.Metallic.X);

        // Optionally add noise
        if (Spec.bUseNoise && !Spec.NoiseTexture.IsEmpty())
        {
            UTexture* NoiseTex = LoadObject<UTexture*>(nullptr, *Spec.NoiseTexture);
            if (NoiseTex)
            {
                Mat->SetTextureParameterValue(TEXT("Noise"), NoiseTex);
            }
        }

        GeneratedMat = Mat;
        OnGenerated.Broadcast(Mat);
        UE_LOG(LogTemp, Log, TEXT("Material generated: %s"), *Spec.Name);
    }
    else
    {
        OnError.Broadcast(FString(TEXT("Failed to create material")));
        UE_LOG(LogTemp, Error, TEXT("Failed to create material: %s"), *Spec.Name);
    }

    RemoveFromRoot();
}

void TTGGMaterialGenerator::ApplyToActor(AActor* TargetActor)
{
    if (!TargetActor) return;
    UStaticMeshComponent* Mesh = Cast<UStaticMeshComponent>(TargetActor->GetComponentByClass(UStaticMeshComponent::StaticClass()));
    if (Mesh && GeneratedMat)
    {
        Mesh->SetMaterial(0, GeneratedMat);
        UE_LOG(LogTemp, Log, TEXT("Applied material to actor: %s"), *TargetActor->GetName());
    }
}

UMaterialInstanceDynamic* TTGGMaterialGenerator::CreateCustomMaterial()
{
    // Create a dynamic material instance from the base material
    // In a full implementation, would create a custom material shader
    UMaterial* BaseMat = UMaterial::GetStaticMaterial();
    if (!BaseMat) return nullptr;

    UMaterialInstanceDynamic* Mat = UMaterialInstanceDynamic::Create(BaseMat, this);
    if (!Mat) return nullptr;

    // Configure based on spec
    Mat->SetVectorParameterValue(TEXT("BaseColor"), Spec.BaseColor);
    Mat->SetVectorParameterValue(TEXT("Emission"), Spec.Emission);
    Mat->SetScalarParameterValue(TEXT("Roughness"), Spec.Roughness.X);
    Mat->SetScalarParameterValue(TEXT("Metallic"), Spec.Metallic.X);

    return Mat;
}