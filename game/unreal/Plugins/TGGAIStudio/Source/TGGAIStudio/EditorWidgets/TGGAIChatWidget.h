#pragma once

#include "CoreMinimal.h"
#include "Blueprint/UserWidget.h"
#include "TGGAIChatWidget.generated.h"

UCLASS()
class TGGAISTUDIO_API UTGGAIChatWidget : public UUserWidget
{
    GENERATED_BODY()

public:
    UTGGAIChatWidget(const FWidget& Widget = FWidget());

    virtual void NativeConstruct() override;

    // Send message to TGG AI
    UFUNCTION(BlueprintCallable, Category="TGG|AI Chat")
    void SendMessage(const FString& Message);

    // Receive AI response
    UFUNCTION()
    void OnAIResponse(const FString& Response);

    // Clear chat history
    UFUNCTION(BlueprintCallable, Category="TGG|AI Chat")
    void ClearChat();

    // Toggle chat visibility
    UFUNCTION(BlueprintCallable, Category="TGG|AI Chat")
    void ToggleVisibility();

    // Set model type (Ollama, etc.)
    UFUNCTION(BlueprintCallable, Category="TGG|AI Chat")
    void SetModelType(const FString& ModelType);

    // Set API endpoint
    UFUNCTION(BlueprintCallable, Category="TGG|AI Chat")
    void SetAPIEndpoint(const FString& Endpoint);

    // Get current model response
    UFUNCTION(BlueprintCallable, Category="TGG|AI Chat")
    FString GetCurrentResponse() const;

private:
    // Chat input field
    UPROPERTY(meta = (BindWidget))
    class UEditableTextBox* ChatInput;

    // Send button
    UPROPERTY(meta = (BindWidget))
    class UButton* SendButton;

    // Chat messages area
    UPROPERTY(meta = (BindWidget))
    class UPanelWidget* ChatMessages;

    // Message list
    TArray<FString> ChatHistory;

    // Current typing indicator
    bool bIsTyping;

    // Ollama integration
    FString CurrentModelType;
    FString CurrentEndpoint;

    // Update chat display
    UFUNCTION()
    void UpdateChatDisplay();

    // Send message to AI model
    UFUNCTION()
    void OnSendButtonClicked();

    // Handle AI response from background thread
    UFUNCTION()
    void HandleAIResponse(const FString& Response);
};