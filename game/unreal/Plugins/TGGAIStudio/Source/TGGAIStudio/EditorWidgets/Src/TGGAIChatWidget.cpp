#include "TGGAIChatWidget.h"
#include "Components/EditableTextBox.h"
#include "Components/Button.h"
#include "Components/ScrollBox.h"
#include "Kismet/KismetTextLibrary.h"
#include "TGGAIStudioModule.h"
#include "Async/Async.h"
#include "HttpModule.h"

UTGGAIChatWidget::UTGGAIChatWidget()
    : bIsTyping(false)
    , CurrentModelType(TEXT("ollama"))
    , CurrentEndpoint(TEXT("http://localhost:11434"))
{
}

void UTGGAIChatWidget::NativeConstruct()
{
    Super::NativeConstruct();
    if (SendButton) SendButton->OnClicked.AddDynamic(this, &UTGGAIChatWidget::OnSend);
    UpdateChat(TEXT("TGG AI: Local Ollama ready."));
}

void UTGGAIChatWidget::OnSend()
{
    if (!ChatInput) return;
    FString Msg = ChatInput->GetText().ToString();
    if (Msg.IsEmpty()) return;
    ChatHistory.Add(FString(TEXT("You: ")) + Msg);
    ChatInput->SetText(FText());
    AsyncTask(ENTPriency::TP_Subthread, [this, Msg]()
    {
        FString R = CallOllama(Msg);
        UpdateChatLog(FString(TEXT("AI: ")) + R);
    });
}

TArray<FString> UTGGAIChatWidget::ChatHistory;

void UTGGAIChatWidget::UpdateChat(const FString& M)
{
    FString Disp;
    for (int32 i = 0; i < ChatHistory.Num(); i++) Disp += ChatHistory[i] + TEXT("\n\n");
    // Would bind to a TextBlock in the widget
    UE_LOG(LogTemp, Log, TEXT("Chat: %s"), *Disp);
}

FString UTGGAIChatWidget::CallOllama(const FString& Prompt)
{
    FString Url = CurrentEndpoint + TEXT("/api/generate");
    FBody = FString::Printf(TEXT("{\"model\":\"%s\",\"prompt\":\"%s\",\"stream\":false}"), *CurrentModelType, *Prompt);

    IHttpModule& H = IHttpModule::Get();
    auto Req = H.CreateRequest();
    Req->SetURL(Url);
    Req->SetMethod("POST");
    Req->SetHeader(TEXT("Content-Type"), TEXT("application/json"));
    Req->SetContentAsString(Body);
    Req->SetTimeout(30);

    auto OnComplete = [this](FHttpRequestPtr R, FHttpResponsePtr Resp, bool OK)
    {
        if (OK && Resp.IsValid())
        {
            FString B = Resp->GetContentAsString();
            TSharedPtr<FJsonObject> O;
            TJsonReaderFactory<TChar>::Create(B)->Read(O);
            if (O.IsValid()) OnAIResponse(O->GetStringField(TEXT("response")));
        }
        else OnAIResponse(TEXT("Ollama error or not running"));
    };

    Req->OnProcessRequestComplete().BindRaw(this, &UTGGAIChatWidget::OnOllamaComplete);
    Req->ProcessRequest();
    return TEXT("...");
}

void UTGGAIChatWidget::OnOllamaComplete(FHttpRequestPtr Req, FHttpResponsePtr Resp, bool bSuccess)
{
    if (bSuccess && Resp.IsValid())
    {
        FString B = Resp->GetContentAsString();
        UE_LOG(LogTemp, Log, TEXT("Ollama: %s"), *B);
        TSharedPtr<FJsonObject> O;
        TJsonReader<TChar>::Read(O, B);
        if (O.IsValid()) OnAIResponse(O->GetStringField(TEXT("response")));
    }
    else OnAIResponse(TEXT("Cannot connect to Ollama"));
}

void UTGGAIChatWidget::OnAIResponse(const FString& Resp)
{
    ChatHistory.Add(Resp);
    UpdateChat(Resp);
}

void UTGGAIChatWidget::ClearChat()
{
    ChatHistory.Empty();
    UpdateChat(TEXT("Chat cleared."));
}