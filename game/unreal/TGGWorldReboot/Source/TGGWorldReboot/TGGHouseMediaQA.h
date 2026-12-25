#pragma once
#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "Styling/SlateBrush.h"
#include "InputCoreTypes.h"
#include "TGGHouseMediaQA.generated.h"

class USceneComponent;
class UWidgetComponent;
class UWidgetInteractionComponent;
class USceneCaptureComponent2D;
class UTextureRenderTarget2D;
class APlayerController;
class ACameraActor;
class SWidget;
namespace TGGInWorldOS { class FState; }

UCLASS()
class TGGWORLDREBOOT_API ATGGHouseMediaQA : public AActor
{
    GENERATED_BODY()
public:
    ATGGHouseMediaQA();
    static bool Enabled(const UWorld* World);
    bool Initialize(APlayerController* InController);
    void ToggleNearest(const FVector& PlayerPosition);
    void NextNearest(const FVector& PlayerPosition, int32 Direction);
    void ActivateNearest(const FVector& PlayerPosition);
    void ToggleMonitorFocus(const FVector& PlayerPosition);
    bool IsMonitorFocused() const { return bFocused; }
    void PointerPress();
    void PointerRelease();
    void TypeKey(FKey Key);
    virtual void Tick(float DeltaSeconds) override;
    virtual void EndPlay(const EEndPlayReason::Type Reason) override;
private:
    UPROPERTY() TObjectPtr<USceneComponent> Root;
    UPROPERTY() TObjectPtr<UWidgetComponent> Television;
    UPROPERTY() TObjectPtr<UWidgetComponent> MonitorA;
    UPROPERTY() TObjectPtr<UWidgetComponent> MonitorB;
    UPROPERTY() TObjectPtr<USceneCaptureComponent2D> Capture;
    UPROPERTY() TObjectPtr<UWidgetInteractionComponent> Pointer;
    UPROPERTY() TObjectPtr<UTextureRenderTarget2D> Target;
    UPROPERTY() TObjectPtr<ACameraActor> DemoCamera;
    UPROPERTY() TObjectPtr<APlayerController> OwnerController;
    TSharedPtr<TGGInWorldOS::FState> MonitorState;
    FSlateBrush CaptureBrush;
    bool bReady=false,bTVPower=false,bDemo=false,bDemoComplete=false;
    int32 Channel=0, DemoStage=0, Captures=0, OffCaptureCount=0;
    bool bFocused=false,bSavedCursor=false,bPointerDown=false,bVirtualPointerClick=false,bVirtualCharacter=false;
    bool bMonitorNoteChanged=false,bMonitorPowerRoundtrip=false,bWrapForward=false,bWrapBackward=false,bOffIgnoresTune=false;
    float CaptureWait=0.f, DemoWait=0.f, CapturePhase=0.f, BroadcastSeconds=0.f;
    int32 LastFeedShot=-1;
    TSharedPtr<SWidget> SportsWidget;
    FRotator ChannelRotation=FRotator::ZeroRotator;
    bool CheckImportedSurfaces() const;
    void RefreshTV();
    void SetTVPower(bool bOn);
    void Tune(int32 Delta);
    void PositionChannel();
    int32 ChannelShot() const;
    FText ProgramSubtitle() const;
    void DemoTick(float DeltaSeconds);
    void SetDemoView(const FVector& Position,const FVector& LookAt);
    bool Shot(const TCHAR* Filename);
    void ExitMonitorFocus();
    void PrepareVirtualNotesClick();
    void FinishVirtualNotesClick();
    int32 NearestDevice(const FVector& Position) const;
};

