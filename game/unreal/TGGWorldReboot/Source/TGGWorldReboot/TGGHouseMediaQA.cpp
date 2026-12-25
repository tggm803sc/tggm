#include "TGGHouseMediaQA.h"
#include "TGGNativeQAPolicy.h"
#include "TGGInWorldOS.h"
#include "Components/WidgetComponent.h"
#include "Components/WidgetInteractionComponent.h"
#include "Components/SceneCaptureComponent2D.h"
#include "Components/SceneComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/StaticMesh.h"
#include "Engine/TextureRenderTarget2D.h"
#include "Engine/World.h"
#include "Engine/Engine.h"
#include "UObject/Package.h"
#include "EngineUtils.h"
#include "Camera/CameraActor.h"
#include "Camera/CameraComponent.h"
#include "GameFramework/PlayerController.h"
#include "GameFramework/Pawn.h"
#include "UnrealClient.h"
#include "Widgets/SOverlay.h"
#include "Widgets/SLeafWidget.h"
#include "Rendering/DrawElements.h"
#include "Widgets/Layout/SBorder.h"
#include "Widgets/Layout/SBox.h"
#include "Widgets/Images/SImage.h"
#include "Widgets/Text/STextBlock.h"
#include "Styling/CoreStyle.h"

namespace
{
    const TCHAR* ReviewMap=TEXT("/Game/TGGWorld/IsolatedImport/QA_ad9001c19f7a4ea8b06acfafc2b68f1c/CollisionReview_b5114074a1d04b418bed2526abe109fd/FamilyHouse_CollisionReview");
    const TCHAR* BaseMesh=TEXT("/Game/TGGWorld/IsolatedImport/QA_ad9001c19f7a4ea8b06acfafc2b68f1c/FamilyHouse/Assets/chester-family-house/StaticMeshes/chester-family-house_mesh_");
    const FVector TVCenter(-600.f,635.f,120.f);
    const FVector DeskCenter(-418.f,-601.6f,110.5f);
    constexpr int32 StationCount=7;
    const TCHAR* StationNames[]={TEXT("01  TGG STUDIO DESK"),TEXT("02  TGG LIVING ROOM"),TEXT("03  TGG HALL LIVE"),TEXT("04  TGG MOVIES"),TEXT("05  TGG NEWS"),TEXT("06  TGG SPORTS"),TEXT("07  TGG MUSIC")};

    class STGGSportsBroadcast : public SLeafWidget
    {
    public:
        SLATE_BEGIN_ARGS(STGGSportsBroadcast) {}
          SLATE_ATTRIBUTE(float,Seconds)
        SLATE_END_ARGS()
        void Construct(const FArguments& InArgs){Seconds=InArgs._Seconds;}
        virtual FVector2D ComputeDesiredSize(float) const override{return FVector2D(800,440);}
        virtual int32 OnPaint(const FPaintArgs&,const FGeometry& G,const FSlateRect&,FSlateWindowElementList& Out,int32 Layer,const FWidgetStyle&,bool) const override
        {
            const FVector2D S=G.GetLocalSize();
            const FSlateBrush* Brush=FCoreStyle::Get().GetBrush(TEXT("WhiteBrush"));
            auto Rect=[&](float X,float Y,float W,float H,const FLinearColor& Color,int32 Add=0){
                FSlateDrawElement::MakeBox(Out,Layer+Add,G.ToPaintGeometry(FVector2f(float(W*S.X),float(H*S.Y)),FSlateLayoutTransform(FVector2f(float(X*S.X),float(Y*S.Y)))),Brush,ESlateDrawEffect::None,Color);
            };
            Rect(0,0,1,1,FLinearColor(.018f,.025f,.043f));
            Rect(.06f,.17f,.88f,.67f,FLinearColor(.55f,.28f,.11f),1);
            const FLinearColor Line(.95f,.82f,.60f); 
            Rect(.06f,.17f,.88f,.006f,Line,2);Rect(.06f,.834f,.88f,.006f,Line,2);Rect(.06f,.17f,.004f,.67f,Line,2);Rect(.936f,.17f,.004f,.67f,Line,2);
            Rect(.498f,.17f,.004f,.67f,Line,2);
            Rect(.06f,.38f,.16f,.25f,FLinearColor(.25f,.19f,.14f),2);
            Rect(.78f,.38f,.16f,.25f,FLinearColor(.25f,.19f,.14f),2);
            Rect(.20f,.38f,.004f,.25f,Line,3);Rect(.78f,.38f,.004f,.25f,Line,3);
            Rect(.08f,.485f,.018f,.04f,FLinearColor(1.f,.3f,.03f),4);Rect(.90f,.485f,.018f,.04f,FLinearColor(1.f,.3f,.03f),4);
            const float T=Seconds.Get(0.f);
            for(int32 I=0;I<5;++I)
            {
                const float Y=.28f+.10f*I+.035f*FMath::Sin(T*.9f+I*.7f);
                const float X1=.20f+.09f*I+.045f*FMath::Sin(T*.75f+I*.5f);
                const float X2=.76f-.09f*I+.045f*FMath::Cos(T*.75f+I*.85f);
                Rect(X1,Y,.019f,.035f,FLinearColor(1.f,.76f,.12f),4);
                Rect(X2,Y+.025f,.019f,.035f,FLinearColor(.10f,.62f,1.f),4);
            }
            const float BX=.5f+.34f*FMath::Sin(T*.85f),BY=.50f+.14f*FMath::Sin(T*1.4f);
            Rect(BX,BY,.012f,.022f,FLinearColor(1.f,.34f,.02f),5);
            return Layer+5;
        }
    private:TAttribute<float> Seconds;
    };
    bool NearBox(const FVector& A,const FVector& B,float Tolerance){return A.Equals(B,Tolerance);}
    void ConfigureSurface(UWidgetComponent* W,const FVector& Center,const FRotator& Rotation,const FVector2D& DrawSize,float WidthCm)
    {
        W->SetWidgetSpace(EWidgetSpace::World);
        W->SetDrawSize(DrawSize);
        W->SetPivot(FVector2D(0.5,0.5));
        W->SetBlendMode(EWidgetBlendMode::Opaque);
        W->SetTwoSided(true);
        W->SetCollisionEnabled(ECollisionEnabled::NoCollision);
        W->SetWorldLocationAndRotation(Center,Rotation);
        W->SetWorldScale3D(FVector(WidthCm/DrawSize.X));
    }
}
ATGGHouseMediaQA::ATGGHouseMediaQA()
{
    PrimaryActorTick.bCanEverTick=true;PrimaryActorTick.bStartWithTickEnabled=false;
    Root=CreateDefaultSubobject<USceneComponent>(TEXT("QA Screen Root"));RootComponent=Root;
    Television=CreateDefaultSubobject<UWidgetComponent>(TEXT("TGG TV Surface"));Television->SetupAttachment(Root);
    MonitorA=CreateDefaultSubobject<UWidgetComponent>(TEXT("TGG Monitor A"));MonitorA->SetupAttachment(Root);
    MonitorB=CreateDefaultSubobject<UWidgetComponent>(TEXT("TGG Monitor B"));MonitorB->SetupAttachment(Root);
    Capture=CreateDefaultSubobject<USceneCaptureComponent2D>(TEXT("Original TGG Broadcast Camera"));Capture->SetupAttachment(Root);
    Capture->SetAbsolute(true,true,true);Capture->bCaptureEveryFrame=false;Capture->bCaptureOnMovement=false;
    Capture->CaptureSource=SCS_FinalColorLDR;Capture->FOVAngle=72.f;
    Pointer=CreateDefaultSubobject<UWidgetInteractionComponent>(TEXT("TGG InGame Monitor Pointer"));Pointer->SetupAttachment(Root);
    Pointer->InteractionSource=EWidgetInteractionSource::Mouse;Pointer->bEnableHitTesting=false;Pointer->InteractionDistance=450.f;Pointer->TraceChannel=ECC_Visibility;Pointer->VirtualUserIndex=9;Pointer->PointerIndex=0;
    SetReplicates(false);
}
bool ATGGHouseMediaQA::Enabled(const UWorld* World)
{
    return World&&World->WorldType==EWorldType::Game&&World->GetNetMode()==NM_Standalone
        &&TGGNativeQA::IsHouseWalkEnabled()&&FParse::Param(FCommandLine::Get(),TEXT("TGGHouseMediaQA"))
        &&World->GetOutermost()->GetName()==ReviewMap;
}
bool ATGGHouseMediaQA::CheckImportedSurfaces() const
{
    if(!Enabled(GetWorld()))return false;
    int32 TVCount=0,DeskCount=0;
    const FString TVPath=FString(BaseMesh)+TEXT("77.chester-family-house_mesh_77"),DeskPath=FString(BaseMesh)+TEXT("159.chester-family-house_mesh_159");
    for(TActorIterator<AActor> It(GetWorld());It;++It)
    {
        TArray<UStaticMeshComponent*> Components;It->GetComponents<UStaticMeshComponent>(Components);
        for(const UStaticMeshComponent* C:Components)
        {
            if(!C||!C->GetStaticMesh())continue;
            const FString Name=C->GetStaticMesh()->GetPathName();
            if(Name==TVPath)
            {UE_LOG(LogTemp,Display,TEXT("TGG_MEDIA TV bounds center=%s extent=%s"),*C->Bounds.Origin.ToString(),*C->Bounds.BoxExtent.ToString());if(!NearBox(C->Bounds.Origin,TVCenter,2.f)||!NearBox(C->Bounds.BoxExtent,FVector(60,.5,33),2.f))return false;++TVCount;}
            else if(Name==DeskPath)
            {UE_LOG(LogTemp,Display,TEXT("TGG_MEDIA monitor bounds center=%s extent=%s"),*C->Bounds.Origin.ToString(),*C->Bounds.BoxExtent.ToString());if(!NearBox(C->Bounds.Origin,DeskCenter,2.f)||!NearBox(C->Bounds.BoxExtent,FVector(53.35,.35,12.6),2.f))return false;++DeskCount;}
        }
    }
    return TVCount==1&&DeskCount==1;
}
bool ATGGHouseMediaQA::Initialize(APlayerController* PC)
{
    if(bReady||!PC||!CheckImportedSurfaces())return false;
    OwnerController=PC;
    ConfigureSurface(Television,FVector(-600,633.8,120),FRotator(0,-90,0),FVector2D(800,440),120.f);
    ConfigureSurface(MonitorA,FVector(-448,-600.7,110.5),FRotator(0,90,0),FVector2D(640,346),46.7f);
    ConfigureSurface(MonitorB,FVector(-388,-600.7,110.5),FRotator(0,90,0),FVector2D(640,346),46.7f);
    for(UWidgetComponent* M:{MonitorA.Get(),MonitorB.Get()}){
        M->SetCollisionEnabled(ECollisionEnabled::QueryOnly);M->SetCollisionResponseToAllChannels(ECR_Ignore);M->SetCollisionResponseToChannel(ECC_Visibility,ECR_Block);
    }
    Television->SetManuallyRedraw(true);
    MonitorA->SetRedrawTime(.25f);MonitorB->SetRedrawTime(.25f);
    MonitorState=MakeShared<TGGInWorldOS::FState>();
    MonitorState->SetClockMinutes(9*60+45);
    MonitorA->SetSlateWidget(TGGInWorldOS::CreateMonitor(MonitorState.ToSharedRef()));
    MonitorB->SetSlateWidget(TGGInWorldOS::CreateMonitor(MonitorState.ToSharedRef()));
    Target=NewObject<UTextureRenderTarget2D>(this,TEXT("TGG_OriginalBroadcastRT"));
    if(!Target)return false;
    Target->RenderTargetFormat=RTF_RGBA8;
    Target->InitAutoFormat(640,352);
    Target->UpdateResourceImmediate(true);
    Capture->TextureTarget=Target;
    Capture->HideActorComponents(this);
    CaptureBrush.SetResourceObject(Target);
    CaptureBrush.ImageSize=FVector2D(640,352);
    CaptureBrush.DrawAs=ESlateBrushDrawType::Image;
    bReady=true;SetTVPower(true);
    bDemo=FParse::Param(FCommandLine::Get(),TEXT("TGGHouseMediaAutoQA"));
    SetActorTickEnabled(true);
    return true;
}
FText ATGGHouseMediaQA::ProgramSubtitle() const
{
    const int32 Sec=FMath::FloorToInt(BroadcastSeconds);
    if(Channel==3)return FText::FromString(FString::Printf(TEXT("MOVING DAY  |  Original live-rendered film scene %d"),1+(Sec/8)%3));
    if(Channel==4){
        const FVector P=OwnerController&&OwnerController->GetPawn()?OwnerController->GetPawn()->GetActorLocation():FVector::ZeroVector;
        const TCHAR* Room=P.X<-300.f&&P.Y<0?TEXT("Bedroom"):P.Y>350.f?TEXT("Living room"):TEXT("Hallway");
        return FText::FromString(FString::Printf(TEXT("FICTIONAL TGG NEWS  |  LIVE: Jordan near %s  |  %02d:%02d"),Room,(Sec/60)%60,Sec%60));
    }
    if(Channel==5){
        const int32 Poss=Sec/4,Clock=240-(Sec%240),Quarter=1+(Sec/240)%4;
        return FText::FromString(FString::Printf(TEXT("SIMULATED TGG LEAGUE  |  STARS %02d  -  %02d FLYERS  |  Q%d  %02d:%02d"),(Poss*7/5)%100,(Poss*5/4)%100,Quarter,Clock/60,Clock%60));
    }
    if(Channel==6)return FText::FromString(FString::Printf(TEXT("TGG MUSIC  |  Original silent studio visual  |  LIVE %02d:%02d"),(Sec/60)%60,Sec%60));
    const TCHAR* Captions[]={TEXT("Original in-world studio feed"),TEXT("Original in-world Family House feed"),TEXT("Original in-world hallway feed")};
    return FText::FromString(FString::Printf(TEXT("%s   |   LIVE %02d:%02d"),Captions[Channel],(Sec/60)%60,Sec%60));
}
int32 ATGGHouseMediaQA::ChannelShot() const
{
    if(Channel<3)return Channel;
    if(Channel==3)return (FMath::FloorToInt(BroadcastSeconds/8.f)+1)%3;
    if(Channel==4)return (FMath::FloorToInt(BroadcastSeconds/10.f)%2)?1:2;
    if(Channel==6)return 0;
    return -1;
}
void ATGGHouseMediaQA::RefreshTV()
{
    SportsWidget.Reset();
    if(!bTVPower)
    {
        Television->SetSlateWidget(SNew(SBorder).BorderBackgroundColor(FLinearColor(0.003f,0.004f,0.006f,1.f))
            [SNew(SBox).HAlign(HAlign_Right).VAlign(VAlign_Bottom)[SNew(STextBlock).Text(FText::FromString(TEXT("TGG  •  STANDBY"))).ColorAndOpacity(FSlateColor(FLinearColor(.45f,.45f,.45f)))]]);
    }
    else
    {
        TSharedRef<SWidget> Picture=SNew(SImage).Image(&CaptureBrush);
        if(Channel==5){SportsWidget=SNew(STGGSportsBroadcast).Seconds_Lambda([this](){return BroadcastSeconds;});Picture=SportsWidget.ToSharedRef();}
        Television->SetSlateWidget(
            SNew(SOverlay)
            +SOverlay::Slot()[Picture]
            +SOverlay::Slot().VAlign(VAlign_Top).HAlign(HAlign_Left)
            [SNew(SBorder).BorderImage(FCoreStyle::Get().GetBrush(TEXT("WhiteBrush"))).Padding(10).BorderBackgroundColor(FLinearColor(.015f,.02f,.025f,1.f))
             [SNew(STextBlock).Text(FText::FromString(StationNames[Channel])).Font(FCoreStyle::GetDefaultFontStyle(TEXT("Bold"),20)).ColorAndOpacity(FSlateColor(FLinearColor(1.f,.76f,.22f)))]]
            +SOverlay::Slot().VAlign(VAlign_Bottom)
            [SNew(SBorder).BorderImage(FCoreStyle::Get().GetBrush(TEXT("WhiteBrush"))).Padding(8).BorderBackgroundColor(FLinearColor(.015f,.02f,.025f,1.f))
             [SNew(STextBlock).Text_Lambda([this](){return ProgramSubtitle();}).ColorAndOpacity(FSlateColor(FLinearColor::White)).Font(FCoreStyle::GetDefaultFontStyle(TEXT("Regular"),13))]]);
    }
    Television->RequestRedraw();
}
void ATGGHouseMediaQA::PositionChannel()
{
    const int32 ShotIndex=ChannelShot();LastFeedShot=ShotIndex;if(ShotIndex<0)return;
    const FVector P[]={FVector(-550,-482,153),FVector(-735,555,160),FVector(-145,70,175)};
    const FVector L[]={FVector(-418,-602,111),FVector(-565,452,115),FVector(-160,-300,115)};
    ChannelRotation=(L[ShotIndex]-P[ShotIndex]).Rotation();CapturePhase=0.f;Capture->SetWorldLocationAndRotation(P[ShotIndex],ChannelRotation);
}
void ATGGHouseMediaQA::SetTVPower(bool bOn)
{
    bTVPower=bOn;CaptureWait=0.f;
    if(bOn)PositionChannel();
    RefreshTV();
}
void ATGGHouseMediaQA::Tune(int32 Delta)
{
    if(!bTVPower)return;
    Channel=(Channel+(Delta>0?1:StationCount-1))%StationCount;PositionChannel();CaptureWait=0.f;RefreshTV();
}
int32 ATGGHouseMediaQA::NearestDevice(const FVector& P) const
{
    const float T=FVector::Dist2D(P,TVCenter),D=FVector::Dist2D(P,DeskCenter);
    if(T<=285&&T<D)return 1;
    if(D<=230)return 2;
    return 0;
}
void ATGGHouseMediaQA::ToggleNearest(const FVector& P)
{
    if(!bReady||bDemo||bFocused)return;
    switch(NearestDevice(P)){case 1:SetTVPower(!bTVPower);break;case 2:MonitorState->Apply(TGGInWorldOS::ECommand::Power);break;default:break;}
}
void ATGGHouseMediaQA::NextNearest(const FVector& P,int32 D)
{
    if(!bReady||bDemo)return;
    switch(NearestDevice(P)){case 1:Tune(D);break;case 2:MonitorState->Apply(D>0?TGGInWorldOS::ECommand::NextApp:TGGInWorldOS::ECommand::PreviousApp);break;default:break;}
}
void ATGGHouseMediaQA::ActivateNearest(const FVector& P)
{
    if(bReady&&!bDemo&&NearestDevice(P)==2)MonitorState->Apply(TGGInWorldOS::ECommand::Action);
}

void ATGGHouseMediaQA::ToggleMonitorFocus(const FVector& P)
{
    if(bFocused){ExitMonitorFocus();return;}
    if(!bReady||bDemo||!OwnerController||NearestDevice(P)!=2)return;
    SetDemoView(FVector(-388,-455,120),FVector(-388,-601,110.5f));
    if(!DemoCamera)return;
    bSavedCursor=OwnerController->bShowMouseCursor;
    FInputModeGameAndUI Mode;Mode.SetHideCursorDuringCapture(false);Mode.SetLockMouseToViewportBehavior(EMouseLockMode::DoNotLock);
    OwnerController->SetInputMode(Mode);OwnerController->bShowMouseCursor=true;
    Pointer->InteractionSource=EWidgetInteractionSource::Mouse;Pointer->bEnableHitTesting=true;bFocused=true;
    if(GEngine)GEngine->AddOnScreenDebugMessage(-1,6.f,FColor::Yellow,TEXT("TGG Computer: click an app, type in Notes. F2/Escape returns to game."));
}
void ATGGHouseMediaQA::ExitMonitorFocus()
{
    PointerRelease();if(Pointer)Pointer->bEnableHitTesting=false;
    if(OwnerController){
        OwnerController->bShowMouseCursor=bSavedCursor;OwnerController->SetInputMode(FInputModeGameOnly());
        if(OwnerController->GetPawn())OwnerController->SetViewTarget(OwnerController->GetPawn());
    }
    bFocused=false;
}
void ATGGHouseMediaQA::PointerPress()
{
    if(!bFocused||bPointerDown||!Pointer)return;
    UWidgetComponent* Hover=Pointer->GetHoveredWidgetComponent();
    if(Hover!=MonitorA&&Hover!=MonitorB)return;
    Pointer->PressPointerKey(EKeys::LeftMouseButton);bPointerDown=true;
}
void ATGGHouseMediaQA::PointerRelease()
{
    if(bPointerDown&&Pointer)Pointer->ReleasePointerKey(EKeys::LeftMouseButton);
    bPointerDown=false;
}
void ATGGHouseMediaQA::TypeKey(FKey Key)
{
    if(!bFocused||!MonitorState.IsValid())return;
    if(Key==EKeys::BackSpace){MonitorState->Apply(TGGInWorldOS::ECommand::Erase);return;}
    if(Key==EKeys::SpaceBar){MonitorState->AppendAscii(' ');return;}
    const FString N=Key.GetFName().ToString();
    if(N.Len()==1&&N[0]>='A'&&N[0]<='Z')
    {
        const bool Shift=OwnerController&&(OwnerController->IsInputKeyDown(EKeys::LeftShift)||OwnerController->IsInputKeyDown(EKeys::RightShift));
        MonitorState->AppendAscii(char(Shift?N[0]:FChar::ToLower(N[0])));return;
    }
    const FKey Digits[]={EKeys::Zero,EKeys::One,EKeys::Two,EKeys::Three,EKeys::Four,EKeys::Five,EKeys::Six,EKeys::Seven,EKeys::Eight,EKeys::Nine};
    for(int32 I=0;I<10;++I)if(Key==Digits[I]){MonitorState->AppendAscii(char('0'+I));return;}
    if(Key==EKeys::Period)MonitorState->AppendAscii('.');
    else if(Key==EKeys::Comma)MonitorState->AppendAscii(',');
    else if(Key==EKeys::Hyphen)MonitorState->AppendAscii('-');
}
void ATGGHouseMediaQA::PrepareVirtualNotesClick()
{
    // Engine-native synthetic pointer only. Transform known monitor pixel to world plane.
    const FVector Local(0.f,320.f-150.f,173.f-155.f);
    const FVector WorldHit=MonitorB->GetComponentTransform().TransformPosition(Local);
    FVector2D Pixel;MonitorB->GetLocalHitLocation(WorldHit,Pixel);
    UE_LOG(LogTemp,Display,TEXT("TGG_MEDIA_POINTER target pixel=%s"),*Pixel.ToString());
    FHitResult Hit(this,MonitorB,WorldHit,MonitorB->GetForwardVector());
    Hit.bBlockingHit=true;Hit.Location=WorldHit;Hit.ImpactPoint=WorldHit;Hit.Distance=100.f;
    Hit.TraceStart=WorldHit+MonitorB->GetForwardVector()*100.f;Hit.TraceEnd=WorldHit;
    Pointer->InteractionSource=EWidgetInteractionSource::Custom;Pointer->bEnableHitTesting=true;Pointer->SetCustomHitResult(Hit);
}
void ATGGHouseMediaQA::FinishVirtualNotesClick()
{
    const bool Hit=Pointer->GetHoveredWidgetComponent()==MonitorB&&Pointer->IsOverInteractableWidget();
    if(Hit){Pointer->PressPointerKey(EKeys::LeftMouseButton);Pointer->ReleasePointerKey(EKeys::LeftMouseButton);}
    bVirtualPointerClick=Hit&&MonitorState->GetScreenIndex()==2;
    const auto Old=MonitorState->GetNote();
    if(bVirtualPointerClick)Pointer->SendKeyChar(TEXT("!"));
    bVirtualCharacter=bVirtualPointerClick&&MonitorState->GetNote()!=Old;
    // Keep separate state proof even if virtual pointer or keyboard routing fails.
    if(!bVirtualPointerClick)MonitorState->OpenApp(TGGInWorldOS::EApp::Notes);
    if(!bVirtualCharacter)MonitorState->AppendAscii('!');
    bMonitorNoteChanged=MonitorState->GetNote()!=Old&&MonitorState->GetScreenIndex()==2;
    UE_LOG(LogTemp,Display,TEXT("TGG_MEDIA_POINTER hit=%d clicked=%d char=%d"),Hit,bVirtualPointerClick,bVirtualCharacter);
    Pointer->SetCustomHitResult(FHitResult());Pointer->bEnableHitTesting=false;Pointer->InteractionSource=EWidgetInteractionSource::Mouse;
}

void ATGGHouseMediaQA::SetDemoView(const FVector& P,const FVector& Look)
{
    if(!DemoCamera)DemoCamera=GetWorld()->SpawnActor<ACameraActor>();
    if(!DemoCamera||!OwnerController)return;
    DemoCamera->SetActorLocationAndRotation(P,(Look-P).Rotation());
    DemoCamera->GetCameraComponent()->SetFieldOfView(70.f);
    OwnerController->SetViewTarget(DemoCamera);
}
bool ATGGHouseMediaQA::Shot(const TCHAR* Name)
{
    const FString Path=TGGNativeQA::ReceiptPath(Name);
    if(IFileManager::Get().FileSize(*Path)>0&&!FScreenshotRequest::IsScreenshotRequested())return true;
    if(!FScreenshotRequest::IsScreenshotRequested())FScreenshotRequest::RequestScreenshot(Path,false,false);
    return false;
}
void ATGGHouseMediaQA::DemoTick(float Delta)
{
    if(!bDemo||bDemoComplete)return;
    DemoWait+=Delta;
    if(DemoWait>12.f){bDemoComplete=true;bDemo=false;TGGNativeQA::WriteReceipt(TEXT("{\"schema\":\"tgg.house.media-screen.qa.v1\",\"status\":\"HOLD_SCREENSHOT_DEADLINE\"}"),TEXT("house-media-qa.json"));if(OwnerController&&OwnerController->GetPawn())OwnerController->SetViewTarget(OwnerController->GetPawn());return;}
    switch(DemoStage)
    {
        case 0:
            if(DemoWait<2.f)return;
            SetDemoView(FVector(-465,-468,130),FVector(-418,-601,111));DemoStage++;DemoWait=0;break;
        case 1:
            if(DemoWait<2.f)return;
            if(!Shot(TEXT("media-monitor-home.png")))return;
            PrepareVirtualNotesClick();DemoStage=9;DemoWait=0;break;
        case 9:
            if(DemoWait<.7f)return;
            FinishVirtualNotesClick();DemoStage=2;DemoWait=0;break;
        case 2:
            if(DemoWait<2.f)return;
            if(!Shot(TEXT("media-monitor-app.png")))return;
            MonitorState->Apply(TGGInWorldOS::ECommand::Power);
            bMonitorPowerRoundtrip=!MonitorState->IsPowered();
            MonitorState->Apply(TGGInWorldOS::ECommand::Power);
            bMonitorPowerRoundtrip &= MonitorState->IsPowered()&&MonitorState->IsHome();
            SetDemoView(FVector(-600,530,125),TVCenter);DemoStage++;DemoWait=0;break;
        case 3:
            if(DemoWait<2.f)return;
            if(!Shot(TEXT("media-tv-01.png")))return;
            DemoStage++;DemoWait=0;break;
        case 4:
            if(DemoWait<2.f)return;
            if(!Shot(TEXT("media-tv-01-b.png")))return;
            Tune(1);DemoStage++;DemoWait=0;break;
        case 5:
            if(DemoWait<2.f)return;
            if(!Shot(TEXT("media-tv-02.png")))return;
            Tune(1);DemoStage++;DemoWait=0;break;
        case 6:
            if(DemoWait<2.f)return;
            if(!Shot(TEXT("media-tv-03.png")))return;
            Tune(1);DemoStage=10;DemoWait=0;break;
        case 10:
            if(DemoWait<2.f)return;
            if(!Shot(TEXT("media-tv-movie.png")))return;
            Tune(1);DemoStage=11;DemoWait=0;break;
        case 11:
            if(DemoWait<2.f)return;
            if(!Shot(TEXT("media-tv-news.png")))return;
            Tune(1);DemoStage=12;DemoWait=0;break;
        case 12:
            if(DemoWait<2.f)return;
            if(!Shot(TEXT("media-tv-sports.png")))return;
            DemoStage=13;DemoWait=0;break;
        case 13:
            if(DemoWait<4.5f)return;
            if(!Shot(TEXT("media-tv-sports-b.png")))return;
            Tune(1);DemoStage=14;DemoWait=0;break;
        case 14:
            if(DemoWait<2.f)return;
            if(!Shot(TEXT("media-tv-music.png")))return;
            Tune(1);bWrapForward=Channel==0;
            Tune(-1);bWrapBackward=Channel==6;
            SetTVPower(false);OffCaptureCount=Captures;Tune(1);bOffIgnoresTune=Channel==6;
            DemoStage=7;DemoWait=0;break;
        case 7:
            if(DemoWait<2.f)return;
            if(!Shot(TEXT("media-tv-off.png")))return;DemoStage++;DemoWait=0;break;
        case 8:
            if(DemoWait<2.f)return;
            {
                bool Images=true;
                for(const TCHAR* N:{TEXT("media-monitor-home.png"),TEXT("media-monitor-app.png"),TEXT("media-tv-01.png"),TEXT("media-tv-01-b.png"),TEXT("media-tv-02.png"),TEXT("media-tv-03.png"),TEXT("media-tv-movie.png"),TEXT("media-tv-news.png"),TEXT("media-tv-sports.png"),TEXT("media-tv-sports-b.png"),TEXT("media-tv-music.png"),TEXT("media-tv-off.png")})
                    Images &= IFileManager::Get().FileSize(*TGGNativeQA::ReceiptPath(N))>0;
                const bool StateOK=bMonitorNoteChanged&&bMonitorPowerRoundtrip&&bWrapForward&&bWrapBackward&&bOffIgnoresTune&&Captures==OffCaptureCount;
                const FString Json=FString::Printf(TEXT("{\"schema\":\"tgg.house.media-screen.qa.v1\",\"status\":\"%s\",\"imported_screen_meshes_verified\":true,\"channel_count\":7,\"channel_index\":%d,\"tv_off\":%s,\"capture_requests\":%d,\"twelve_screenshots_saved\":%s,\"monitor_note_changed\":%s,\"monitor_power_roundtrip\":%s,\"channel_wrap_both_directions\":%s,\"off_channel_unchanged\":%s,\"off_capture_idle\":%s,\"virtual_pointer_clicked_notes\":%s,\"virtual_character_routed\":%s,\"visual_check_required\":true,\"external_media\":false,\"physical_controls_verified\":false}"),Images&&StateOK&&Channel==6&&!bTVPower&&Captures>6?TEXT("CANDIDATE"):TEXT("HOLD"),Channel,!bTVPower?TEXT("true"):TEXT("false"),Captures,Images?TEXT("true"):TEXT("false"),bMonitorNoteChanged?TEXT("true"):TEXT("false"),bMonitorPowerRoundtrip?TEXT("true"):TEXT("false"),bWrapForward&&bWrapBackward?TEXT("true"):TEXT("false"),bOffIgnoresTune?TEXT("true"):TEXT("false"),Captures==OffCaptureCount?TEXT("true"):TEXT("false"),bVirtualPointerClick?TEXT("true"):TEXT("false"),bVirtualCharacter?TEXT("true"):TEXT("false"));
                TGGNativeQA::WriteReceipt(Json,TEXT("house-media-qa.json"));
                UE_LOG(LogTemp,Display,TEXT("TGG_HOUSE_MEDIA_QA %s"),*Json);
            }
            SetTVPower(true);bDemoComplete=true;bDemo=false;
            if(OwnerController&&OwnerController->GetPawn())OwnerController->SetViewTarget(OwnerController->GetPawn());
            break;
        default: break;
    }
}
void ATGGHouseMediaQA::Tick(float DeltaSeconds)
{
    Super::Tick(DeltaSeconds);
    if(!bReady)return;
    BroadcastSeconds+=DeltaSeconds;CaptureWait+=DeltaSeconds;
    if(bTVPower&&CaptureWait>=.16f&&Capture->TextureTarget)
    {CaptureWait=0;const int32 Wanted=ChannelShot();if(Wanted!=LastFeedShot)PositionChannel();if(Wanted>=0){CapturePhase+=.16f;FRotator R=ChannelRotation;R.Yaw+=FMath::Sin(CapturePhase*.7f)*3.5f;Capture->SetWorldRotation(R);Capture->CaptureScene();++Captures;}if(SportsWidget.IsValid())SportsWidget->Invalidate(EInvalidateWidgetReason::Paint);Television->RequestRedraw();}
    DemoTick(DeltaSeconds);
}
void ATGGHouseMediaQA::EndPlay(const EEndPlayReason::Type Reason)
{
    if(bFocused)ExitMonitorFocus();
    if(OwnerController&&DemoCamera&&OwnerController->GetViewTarget()==DemoCamera&&OwnerController->GetPawn())OwnerController->SetViewTarget(OwnerController->GetPawn());
    if(DemoCamera)DemoCamera->Destroy();
    if(Capture)Capture->TextureTarget=nullptr;
    Super::EndPlay(Reason);
}

