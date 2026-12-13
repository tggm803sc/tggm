#pragma once

#include "CoreMinimal.h"
#include "Kismet/BlueprintAsyncActionBase.h"
#include "TGGAndroidRemote.generated.h"

USTRUCT(BlueprintType)
struct FAndroidDeviceInfo
{
    GENERATED_BODY()
    UPROPERTY(EditAnywhere, BlueprintReadWrite)
    FString DeviceID;

    UPROPERTY(EditAnywhere, BlueprintReadWrite)
    FString DeviceName;

    UPROPERTY(EditAnywhere, BlueprintReadWrite)
    FString OSVersion;

    UPROPERTY(EditAnywhere, BlueprintReadWrite)
    FString Architecture;

    UPROPERTY(EditAnywhere, BlueprintReadWrite)
    bool bIsConnected;
};

UCLASS()
class TGGAISTUDIO_API TTGGAAndroidRemote : public UBlueprintAsyncActionBase
{
    GENERATED_BODY()

public:
    UPROPERTY(BlueprintAssignable)
    FOnDeviceConnected OnConnected;

    UPROPERTY(BlueprintAssignable)
    FOnDeviceDisconnected OnDisconnected;

    UPROPERTY(BlueprintAssignable)
    FOnLogMessage OnLog;

    UFUNCTION(BlueprintCallable, Category="TGG|Android Remote")
    static TTGGAAndroidRemote* Connect();

    UFUNCTION(BlueprintCallable, Category="TGG|Android Remote")
    void Disconnect();

    UFUNCTION(BlueprintCallable, Category="TGG|Android Remote")
    TArray<FAndroidDeviceInfo> ListDevices();

    UFUNCTION(BlueprintCallable, Category="TGG|Android Remote")
    void DeployAsset(const FString& AssetPath, const FString& RemotePath);

    UFUNCTION(BlueprintCallable, Category="TGG|Android Remote")
    void ExecuteCommand(const FString& Command);

    UFUNCTION(BlueprintReadOnly, Category="TGG|Android Remote")
    bool IsConnected() const;

private:
    bool bIsConnected;
    FString ServerEndpoint;

    void CheckConnection();
};