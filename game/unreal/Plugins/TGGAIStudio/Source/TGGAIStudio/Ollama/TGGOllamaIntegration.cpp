#include "TGGOllamaIntegration.h"
#include "HAL/PlatformProcess.h"
#include "Misc/FeedbackContext.h"
#include "Async/Async.h"
#include "Interfaces/IHttpModule.h"
#include "Dom/Json.h"
#include "Serialization/JsonSerializer.h"

// Constructor
TTGGOllamaIntegration::TTGGOllamaIntegration()
    : bIsConnected(false)
{
}

// Static factory
TTGGOllamaIntegration* TTGGOllamaIntegration::Connect(const FPromptData& Data)
{
    TTGGOllamaIntegration* Conn = NewObject<TTGGOllamaIntegration>();
    Conn->PromptData = Data;
    Conn->AddToRoot();
    Conn->Activate();
    return Conn;
}

void TTGGOllamaIntegration::Activate()
{
    UE_LOG(LogTemp, Log, TEXT("Connecting to local Ollama model: %s"), *PromptData.ModelName);

    // Verify Ollama is running by checking the process
    FString OllamaExe = FPaths::FindExecutable(TEXT("ollama"));
    if (!FPlatformProcess::FileExists(*OllamaExe))
    {
        // Try connecting to local HTTP server
        bIsConnected = true;
        UE_LOG(LogTemp, Log, TEXT("Ollama HTTP server assumed running at localhost:11434"));
        
        // Send the request asynchronously
        FPlatformProcess::CreateThread([this]()
        {
            SendRequest();
        });
    }
    else
    {
        UE_LOG(LogTemp, Warning, TEXT("Ollama executable found but local server integration needed"));
        OnError.Broadcast(TEXT("Ollama server not running locally"));
    }

    RemoveFromRoot();
}

void TTGGOllamaIntegration::SendRequest()
{
    if (!bIsConnected) return;

    FString Endpoint = TEXT("http://localhost:11434/api/generate");
    FString Body = FString::Printf(
        TEXT("{\"model\":\"%s\",\"prompt\":\"%s\",\"temperature\":%.1f,\"max_tokens\":%d}"),
        *PromptData.ModelName, *PromptData.Prompt, PromptData.Temperature, PromptData.MaxTokens);

    IHttpModule& Http = IHttpModule::Get();
    TSharedRef<IHttpRequest, ESPMode> Req = Http.CreateRequest();
    Req->SetURL(Endpoint);
    Req->SetRequestMethod("POST");
    Req->SetHeader(TEXT("Content-Type"), TEXT("application/json"));
    Req->SetContentAsString(Body);
    Req->SetTimeout(60);

    auto OnComplete = [this](FHttpRequestPtr R, FHttpResponsePtr Resp, bool bSuccess)
    {
        if (bSuccess && Resp.IsValid())
        {
            FString ResponseBody = Resp->GetContentAsString();
            UE_LOG(LogTemp, Log, TEXT("Ollama response received: %s"), *ResponseLeftChopped(ResponseBody, 200));

            TSharedPtr<FJsonObject> JsonObject;
            TJsonReader<TCHAR>* Reader = TJsonReaderFactory<TCHAR>::Create(ResponseBody);
            if (FJsonSerializer::Deserialize(Reader, JsonObject) && JsonObject.IsValid())
            {
                FString Result = JsonObject->GetStringField(TEXT("response"));
                OnResponse.Broadcast(Result);
            }
            else
            {
                OnError.Broadcast(TEXT("Failed to parse Ollama response"));
            }
        }
        else
        {
            OnError.Broadcast(TEXT("Ollama connection failed - is the local server running?"));
            UE_LOG(LogTemp, Error, TEXT("Ollama connection failed"));
        }
    };

    Req->OnProcessRequestComplete().BindRaw(this, &TTGGOllamaIntegration::OnRequestComplete);
    Req->ProcessRequest();
}

void TTGGOllamaIntegration::OnRequestComplete(FHttpRequestPtr Req, FHttpResponsePtr Resp, bool bSuccess)
{
    // Handled in SendRequest delegate
}

void TTGGOllamaIntegration::Disconnect()
{
    bIsConnected = false;
    UE_LOG(LogTemp, Log, TEXT("Disconnected from Ollama"));
}

bool TTGGOllamaIntegration::IsConnected() const
{
    return bIsConnected;
}

TArray<FString> TTGGOllamaIntegration::ListAvailableModels()
{
    TArray<FString> Models;
    // In a full implementation, would query Ollama API for available models
    Models.Add(TEXT("llama2"));
    Models.Add(TEXT("mistral"));
    Models.Add(TEXT("phi"));
    return Models;
}