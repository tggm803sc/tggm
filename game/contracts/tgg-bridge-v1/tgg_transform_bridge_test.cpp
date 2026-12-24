#include "TGGTransformBridge.h"
#include <cassert>
#include <cmath>
#include <cstdio>
using namespace tgg::bridge::v1;
void near(double a,double b){assert(std::fabs(a-b)<1e-9);}
void mat(const Mat3&a,const Mat3&b){for(int i=0;i<3;++i)for(int j=0;j<3;++j)near(a[i][j],b[i][j]);}
int main(){
static_assert(kTickHz==60);
Vec3 p{3.048,1.2192,-3.048};auto u=ThreePosToUnrealCm(p);near(u.x,304.8);near(u.y,304.8);near(u.z,121.92);auto q=UnrealCmPosToThree(u);near(q.x,p.x);near(q.y,p.y);near(q.z,p.z);
Mat3 i{{{1,0,0},{0,1,0},{0,0,1}}};mat(ThreeMat3ToUnrealMat3(i),i);mat(UnrealMat3ToThreeMat3(i),i);
Mat3 r{{{0,0,1},{0,1,0},{-1,0,0}}},expected{{{0,1,0},{-1,0,0},{0,0,1}}};mat(ThreeMat3ToUnrealMat3(r),expected);mat(UnrealMat3ToThreeMat3(expected),r);
double c=std::cos(.37),s=std::sin(.37),d=std::cos(.81),e=std::sin(.81);Mat3 arbitrary{{{d,e*s,e*c},{0,c,-s},{-e,d*s,d*c}}};mat(UnrealMat3ToThreeMat3(ThreeMat3ToUnrealMat3(arbitrary)),arbitrary);
uint32_t seed=0x12345678u;for(uint32_t v:{2274908837u,358294691u,1210119364u}){assert(NextRandomUint32(seed,seed)==EBridgeStatus::Ok);assert(seed==v);}assert(NextRandomUint32(0,seed)==EBridgeStatus::InvalidZeroSeed&&seed==0);
std::vector<BridgeCommand> out;assert(SortCommands({{12,2,5},{12,1,9},{11,9,1}},out)==EBridgeStatus::Ok);assert(out.size()==3&&out[0].tickIndex==11&&out[1].actorId==1&&out[2].actorId==2);assert(SortCommands({{5,1,2},{5,1,2}},out)==EBridgeStatus::DuplicateCommandKey&&out.empty());
std::puts("PASS tgg.bridge.v1 C++ parity (7 groups)");
}
