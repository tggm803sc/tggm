#pragma once
#include "CoreMinimal.h"
#include "Blueprint/UserWidget.h"
#include "TGGWorldIntroWidget.generated.h"

class UTextBlock;

UCLASS()
class TGGWORLDREBOOT_API UTGGWorldIntroWidget : public UUserWidget
{
    GENERATED_BODY()
protected:
    virtual void NativeOnInitialized() override;
    virtual FReply NativeOnKeyDown(const FGeometry& InGeometry, const FKeyEvent& InKeyEvent) override;

private:
    UPROPERTY(Transient)
    TObjectPtr<UTextBlock> HelpText;

    UFUNCTION() void EnterWorld();
    UFUNCTION() void DisplayControls();
    UFUNCTION() void QuitWorld();
};
