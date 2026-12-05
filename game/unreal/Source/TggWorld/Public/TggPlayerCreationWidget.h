#pragma once
#include "CoreMinimal.h"
#include "Blueprint/UserWidget.h"
#include "TggPlayerCreationWidget.generated.h"

class UButton;
class UComboBoxString;
class UEditableTextBox;
class UTextBlock;

DECLARE_DYNAMIC_MULTICAST_DELEGATE(FTggPlayerProfileCommitted);

UCLASS()
class TGGWORLD_API UTggPlayerCreationWidget : public UUserWidget
{
    GENERATED_BODY()
public:
    UPROPERTY(BlueprintAssignable, Category="TGG|Career")
    FTggPlayerProfileCommitted OnProfileCommitted;

protected:
    virtual void NativeConstruct() override;

private:
    void BuildInterface();
    void LoadExistingProfile();

    UFUNCTION()
    void CommitProfile();

    UPROPERTY()
    UEditableTextBox* PlayerNameInput;
    UPROPERTY()
    UComboBoxString* CareerSelect;
    UPROPERTY()
    UComboBoxString* BackgroundSelect;
    UPROPERTY()
    UComboBoxString* AvatarStyleSelect;
    UPROPERTY()
    UTextBlock* StatusText;
    UPROPERTY()
    UButton* StartButton;
};
