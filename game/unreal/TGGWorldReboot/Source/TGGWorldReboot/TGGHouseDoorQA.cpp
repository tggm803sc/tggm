#include "TGGHouseDoorQA.h"
#include "TGGRebootCharacter.h"
#include "TGGNativeQAPolicy.h"
#include "Components/CapsuleComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Components/SceneComponent.h"
#include "Engine/World.h"
#include "Engine/StaticMesh.h"
#include "Engine/StaticMeshActor.h"
#include "UObject/Package.h"
#include "EngineUtils.h"
#include "GameFramework/Character.h"
#include "HAL/PlatformMisc.h"

namespace
{
    const TCHAR* ExpectedHouseMap = TEXT("/Game/TGGWorld/IsolatedImport/QA_ad9001c19f7a4ea8b06acfafc2b68f1c/CollisionReview_b5114074a1d04b418bed2526abe109fd/FamilyHouse_CollisionReview");
    const FName HingeTag(TEXT("TGG_QA_BedroomDoor_Hinge"));
    const FName ColliderTag(TEXT("TGG_QA_BedroomDoor_Collider"));
    const FName LeafTag(TEXT("TGG_QA_BedroomDoor_Leaf"));
    const FVector HingeLocation(-325.f,-212.f,0.f);
    constexpr float ClosedYaw=-90.f, OpenYaw=-180.f, LeafLength=176.f;
    struct FDoor { AActor* Hinge=nullptr; AActor* Collider=nullptr; AActor* Leaf=nullptr; };
    bool NearYaw(float A,float B){return FMath::Abs(FMath::FindDeltaAngleDegrees(A,B))<0.5f;}
    FVector PanelCenter(float Yaw){
        const float R=FMath::DegreesToRadians(Yaw);
        return HingeLocation+FVector(FMath::Cos(R)*88.f,FMath::Sin(R)*88.f,103.f);
    }
    bool FindDoor(UWorld* World,FDoor& D)
    {
        if(!World)return false;
        for(TActorIterator<AActor> It(World);It;++It)
        {
            AActor* A=*It;
            if(A->ActorHasTag(HingeTag)){if(D.Hinge)return false;D.Hinge=A;}
            if(A->ActorHasTag(ColliderTag)){if(D.Collider)return false;D.Collider=A;}
            if(A->ActorHasTag(LeafTag)){if(D.Leaf)return false;D.Leaf=A;}
        }
        if(!D.Hinge||!D.Collider||!D.Leaf||D.Hinge==D.Collider||D.Hinge==D.Leaf||D.Collider==D.Leaf)return false;
        if(D.Collider->GetAttachParentActor()!=D.Hinge||D.Leaf->GetAttachParentActor()!=D.Hinge)return false;
        TArray<AActor*> Kids;D.Hinge->GetAttachedActors(Kids);
        if(Kids.Num()!=2||!Kids.Contains(D.Collider)||!Kids.Contains(D.Leaf)||D.Hinge->GetLevel()!=World->PersistentLevel||D.Leaf->GetLevel()!=World->PersistentLevel||D.Collider->GetLevel()!=World->PersistentLevel)return false;
        if(!D.Hinge->GetRootComponent()||D.Hinge->GetRootComponent()->Mobility!=EComponentMobility::Movable)return false;
        if(FVector::Dist(D.Hinge->GetActorLocation(),HingeLocation)>1.f)return false;
        const FRotator Rot=D.Hinge->GetActorRotation();
        if(!NearYaw(Rot.Pitch,0.f)||!NearYaw(Rot.Roll,0.f)||(!NearYaw(Rot.Yaw,ClosedYaw)&&!NearYaw(Rot.Yaw,OpenYaw)))return false;
        UStaticMeshComponent* C=D.Collider->FindComponentByClass<UStaticMeshComponent>();
        if(!C||!C->GetStaticMesh()||C->GetStaticMesh()->GetPathName()!=TEXT("/Engine/BasicShapes/Cube.Cube")||C->Mobility!=EComponentMobility::Movable||C->GetCollisionResponseToChannel(ECC_Pawn)!=ECR_Block||C->GetCollisionEnabled()!=ECollisionEnabled::QueryAndPhysics||C->IsSimulatingPhysics())return false;
        return FVector::Dist(D.Collider->GetActorLocation(),PanelCenter(Rot.Yaw))<2.f;
    }
    // Full measured sweep, conservatively padded for 1-degree samples and panel thickness.
    // Ignore vertical non-overlap only when the entire capsule is above/below the panel.
    bool SwingTouches(FVector P,float Radius,float HalfHeight)
    {
        if(P.Z+HalfHeight<0.f||P.Z-HalfHeight>206.f)return false;
        P.Z=0.f;
        for(int32 I=0;I<=90;++I){
            const float R=FMath::DegreesToRadians(ClosedYaw-I);
            const FVector Tip=HingeLocation+FVector(FMath::Cos(R)*LeafLength,FMath::Sin(R)*LeafLength,0.f);
            if(FMath::PointDistToSegment(P,HingeLocation,Tip)<=Radius+7.f)return true;
        }
        return false;
    }
    bool AnyCharacterInSwing(UWorld* W)
    {
        for(TActorIterator<ACharacter> It(W);It;++It){
            const UCapsuleComponent* C=It->GetCapsuleComponent();
            if(C&&SwingTouches(C->GetComponentLocation(),C->GetScaledCapsuleRadius(),C->GetScaledCapsuleHalfHeight()))return true;
        }
        return false;
    }
    bool SetYaw(FDoor& D,float Yaw)
    {
        if(!D.Hinge->SetActorRotation(FRotator(0.f,Yaw,0.f),ETeleportType::TeleportPhysics))return false;
        return NearYaw(D.Hinge->GetActorRotation().Yaw,Yaw)&&FVector::Dist(D.Collider->GetActorLocation(),PanelCenter(Yaw))<2.f
            &&FVector::Dist(D.Leaf->GetActorLocation(),PanelCenter(Yaw))<2.f;
    }
    bool Crossing(ATGGRebootCharacter& P,AActor*& HitActor)
    {
        const UCapsuleComponent* C=P.GetCapsuleComponent();
        FHitResult Hit;
        FCollisionQueryParams Params(SCENE_QUERY_STAT(TGGDoorCrossingQA),false,&P);
        const bool b=P.GetWorld()->SweepSingleByChannel(Hit,FVector(-430.f,-300.f,94.f),FVector(-220.f,-300.f,94.f),FQuat::Identity,ECC_Pawn,
            FCollisionShape::MakeCapsule(C->GetScaledCapsuleRadius(),C->GetScaledCapsuleHalfHeight()),Params);
        HitActor=Hit.GetActor();return b;
    }
}
bool TGGHouseDoorQA::Enabled(const ATGGRebootCharacter& P)
{
    return TGGNativeQA::IsHouseWalkEnabled() && FParse::Param(FCommandLine::Get(),TEXT("TGGInteractiveDoorQA"))
        && P.GetWorld() && P.GetWorld()->WorldType==EWorldType::Game && P.GetWorld()->GetNetMode()==NM_Standalone && P.GetWorld()->GetOutermost()->GetName()==ExpectedHouseMap;
}
bool TGGHouseDoorQA::Toggle(ATGGRebootCharacter& P)
{
    if(!Enabled(P))return false;
    FDoor D;
    if(!FindDoor(P.GetWorld(),D)||FVector::Dist2D(P.GetActorLocation(),HingeLocation)>300.f||AnyCharacterInSwing(P.GetWorld()))return false;
    const float Old=D.Hinge->GetActorRotation().Yaw;
    const float Target=NearYaw(Old,ClosedYaw)?OpenYaw:ClosedYaw;
    if(SetYaw(D,Target))return true;
    SetYaw(D,Old);return false;
}
void TGGHouseDoorQA::RunAudit(ATGGRebootCharacter& P)
{
    if(!Enabled(P)||!FParse::Param(FCommandLine::Get(),TEXT("TGGDoorAutoQA")))return;
    FDoor D;AActor* Hit=nullptr;
    const bool Found=FindDoor(P.GetWorld(),D);
    const bool InitialClosed=Found&&NearYaw(D.Hinge->GetActorRotation().Yaw,ClosedYaw);
    const bool ClosedBlocked=InitialClosed&&Crossing(P,Hit)&&Hit==D.Collider;
    const bool Opened=ClosedBlocked&&Toggle(P);
    const bool OpenClear=Opened&&!Crossing(P,Hit);
    const bool ClosedAgain=OpenClear&&Toggle(P)&&Crossing(P,Hit)&&Hit==D.Collider;
    int32 Cycles=0;
    if(ClosedAgain){for(;Cycles<10;++Cycles){if(!Toggle(P)||Crossing(P,Hit)||!Toggle(P)||!Crossing(P,Hit)||Hit!=D.Collider)break;}}
    const bool ObstructionProbe=SwingTouches(FVector(-390,-270,94),42,88)&&!SwingTouches(FVector(-560,-300,94),42,88);
    const bool Pass=ClosedBlocked&&OpenClear&&ClosedAgain&&Cycles==10&&ObstructionProbe;
    const FString Json=FString::Printf(TEXT("{\"schema\":\"tgg.house.interactive-door.qa.v1\",\"status\":\"%s\",\"closed_capsule_blocked\":%s,\"open_capsule_clear\":%s,\"reclosed_capsule_blocked\":%s,\"open_close_cycles\":%d,\"synthetic_swing_obstruction_probe\":%s,\"physical_keyboard_verified\":false}"),Pass?TEXT("PASS"):TEXT("FAIL"),ClosedBlocked?TEXT("true"):TEXT("false"),OpenClear?TEXT("true"):TEXT("false"),ClosedAgain?TEXT("true"):TEXT("false"),Cycles,ObstructionProbe?TEXT("true"):TEXT("false"));
    TGGNativeQA::WriteReceipt(Json,TEXT("interactive-door-qa.json"));
    UE_LOG(LogTemp,Display,TEXT("TGG_INTERACTIVE_DOOR_QA %s"),*Json);
    FPlatformMisc::RequestExit(false);
}
