#include "../TGGWorldReboot/Source/TGGWorldReboot/TGGSeatRemoteReviewState.h"
#include <cassert>
#include <iostream>
using namespace TGGSeatRemoteReview;
int main(){
 Binding b{true,true,true,true,true},missing=b;missing.remoteSocket=false;
 Controller c;assert(!c.request(Command::Sit,missing).accepted);assert(c.seed(true,6,b));assert(!c.request(Command::Next,b).accepted);
 auto sit=c.request(Command::Sit,b);assert(sit.clip==Clip::SitEntry&&!sit.loop);assert(!c.request(Command::Stand,b).accepted);
 assert(!c.finished(sit.token+1,b).accepted);auto hold=c.finished(sit.token,b);assert(hold.clip==Clip::SeatedHold&&hold.loop);
 assert(!c.finished(hold.token,b).accepted);auto next=c.request(Command::Next,b);assert(next.clip==Clip::RemoteGesture&&c.station()==6);
 assert(!c.request(Command::Power,b).accepted);auto n=c.finished(next.token,b);assert(n.mediaChanged&&c.station()==0&&n.loop);
 auto prev=c.request(Command::Previous,b);assert(c.finished(prev.token,b).mediaChanged&&c.station()==6);
 auto off=c.request(Command::Power,b);assert(c.power());assert(c.finished(off.token,b).mediaChanged&&!c.power());assert(!c.request(Command::Next,b).accepted);
 auto on=c.request(Command::Power,b);assert(c.finished(on.token,b).mediaChanged&&c.power());
 auto stand=c.request(Command::Stand,b);assert(stand.clip==Clip::Stand&&!stand.loop);assert(c.finished(stand.token,b).clip==Clip::None&&c.phase()==Phase::Standing);
 auto again=c.request(Command::Sit,b);c.revoke();assert(!c.finished(again.token,b).accepted&&!c.request(Command::Sit,b).accepted);
 std::cout<<"PASS portable guarded sit/hold/gesture/power/channel wrap/stand/revoke contracts; no UE runtime tested\n";
}
