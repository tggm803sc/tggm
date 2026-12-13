#pragma once

#include "CoreMinimal.h"
#include "Kismet/BlueprintAsyncActionBase.h"
#include "TGGPlayablePreview.generated.h"

USTRUCT(BlueprintType)
struct FPreviewConfig
{
    GENERATED_BODY()
    UPROPERTY(EditAnywhere, BlueprintReadWrite)
    FString PreviewName;

    UPROPERTY(EditAnywhere, BlueprintReadWrite)
    FString Description;

    UPROPERTY(EditAnywhere, BlueprintReadWrite)
    bool bIncludeAssets = true;

    UPROPERTY(EditAnywhere, BlueprintReadWrite)
    bool bIncludeCode = true;

    UPROPERTY(EditAnywhere, BlueprintReadWrite)
    int32 BuildVersion = 1;

    UPROPERTY(EditAnywhere, BlueprintReadWrite)
    FString BuildTarget = TEXT("Win64"); // Win64, Android, HTML5
};

UCLASS()
class TGGAISTUDIO_API TTGGPlayablePreview : public UBlueprintAsyncActionBase
{
    GENERATED_BODY()

public:
    UPROPERTY(BlueprintAssignable)
    FOnPreviewGenerated OnGenerated;

    UPROPERTY(BlueprintAssignable)
    FOnPreviewError OnError;

    UFUNCTION(BlueprintCallable, Category="TGG|Previews")
    static TTGGPlayablePreview* GeneratePreview(const FPreviewConfig& Config);

    UFUNCTION(BlueprintCallable, Category="TGG|Previews")
    void Cancel();

    UFUNCTION(BlueprintReadOnly, Category="TGG|Previews")
    bool IsGenerating() const;

    UFUNCTION(BlueprintReadOnly, Category="TGG|Previews")
    FString GetPreviewPath() const;

private:
    FPreviewConfig Config;
    bool bIsGenerating;
    FString PreviewPath;
    float Progress;

    void DoGeneratePreview();
};