#pragma once
// Portable review state only. No actor, physics, save, audio, or asset authority.
// Bind to the reviewed HouseMedia controller only after real isolated UE preflight.
#include <cstdint>
namespace TGGSeatRemoteReview {
enum class Phase { Standing, SitEntry, Hold, Gesture, Stand, Held };
enum class Command { Sit, Power, Next, Previous, Stand };
enum class Clip { None, SitEntry, SeatedHold, RemoteGesture, Stand };
struct Binding { bool isolated=false, actualSkeleton=false, seatClear=false, remoteSocket=false, mediaReady=false; };
struct Effect { bool accepted=false; Clip clip=Clip::None; bool loop=false; uint64_t token=0; bool mediaChanged=false; };
class Controller {
 Phase phase_=Phase::Standing; bool power_=false; int station_=0; uint64_t token_=0; Command pending_=Command::Sit;
 bool authorized(const Binding& b) const { return b.isolated&&b.actualSkeleton&&b.seatClear&&b.remoteSocket&&b.mediaReady; }
 Effect start(Phase p, Clip c, bool loop=false) { phase_=p; return {true,c,loop,++token_,false}; }
public:
 static constexpr int StationCount=7;
 Phase phase() const{return phase_;} bool power() const{return power_;} int station() const{return station_;}
 // Seed from the existing native TV controller, never invent an alternate power state.
 bool seed(bool power,int station,const Binding& b){if(phase_!=Phase::Standing||!authorized(b)||station<0||station>=StationCount)return false;power_=power;station_=station;return true;}
 Effect request(Command cmd,const Binding& b) {
  if(!authorized(b))return {};
  if(phase_==Phase::Standing&&cmd==Command::Sit)return start(Phase::SitEntry,Clip::SitEntry);
  if(phase_!=Phase::Hold)return {};
  if(cmd==Command::Stand)return start(Phase::Stand,Clip::Stand);
  if(cmd!=Command::Power&&cmd!=Command::Next&&cmd!=Command::Previous)return {};
  if(!power_&&cmd!=Command::Power)return {};
  pending_=cmd;return start(Phase::Gesture,Clip::RemoteGesture);
 }
 // Only a genuine completion receipt for the current non-looping clip advances.
 Effect finished(uint64_t token, const Binding& b) {
  if(token!=token_||!authorized(b))return {};
  if(phase_==Phase::SitEntry)return start(Phase::Hold,Clip::SeatedHold,true);
  if(phase_==Phase::Stand)return start(Phase::Standing,Clip::None);
  if(phase_!=Phase::Gesture)return {};
  if(pending_==Command::Power)power_=!power_;
  else if(power_)station_=(station_+(pending_==Command::Next?1:StationCount-1))%StationCount;
  auto e=start(Phase::Hold,Clip::SeatedHold,true);e.mediaChanged=true;return e;
 }
 // Lost authority invalidates callbacks; caller must hold and recover physical actor
 // rather than teleport, auto-stand or change media. No automatic resume.
 void revoke(){phase_=Phase::Held;++token_;}
};
}
