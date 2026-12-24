#pragma once
#include <algorithm>
#include <array>
#include <cstdint>
#include <cstddef>
#include <vector>
namespace tgg::bridge::v1 {
inline constexpr uint32_t kTickHz=60;
enum class EBridgeStatus:uint8_t { Ok, InvalidZeroSeed, DuplicateCommandKey };
struct Vec3 { double x=0,y=0,z=0; };
using Mat3=std::array<std::array<double,3>,3>;
struct BridgeCommand { uint32_t tickIndex=0,actorId=0,actionCode=0; };
inline Vec3 ThreePosToUnrealCm(const Vec3& p) noexcept {return {-p.z*100,p.x*100,p.y*100};}
inline Vec3 UnrealCmPosToThree(const Vec3& p) noexcept {return {p.y/100,p.z/100,-p.x/100};}
inline Mat3 ThreeMat3ToUnrealMat3(const Mat3& r) noexcept {
return {{{r[2][2],-r[2][0],-r[2][1]},{-r[0][2],r[0][0],r[0][1]},{-r[1][2],r[1][0],r[1][1]}}};}
inline Mat3 UnrealMat3ToThreeMat3(const Mat3& r) noexcept {
return {{{r[1][1],r[1][2],-r[1][0]},{r[2][1],r[2][2],-r[2][0]},{-r[0][1],-r[0][2],r[0][0]}}};}
[[nodiscard]] inline EBridgeStatus NextRandomUint32(uint32_t s,uint32_t& out) noexcept {
if(!s){out=0;return EBridgeStatus::InvalidZeroSeed;} s^=s<<13;s^=s>>17;s^=s<<5;out=s;return EBridgeStatus::Ok;}
[[nodiscard]] inline EBridgeStatus SortCommands(const std::vector<BridgeCommand>& in,std::vector<BridgeCommand>& out){
out=in;auto less=[](const BridgeCommand&a,const BridgeCommand&b){if(a.tickIndex!=b.tickIndex)return a.tickIndex<b.tickIndex;if(a.actorId!=b.actorId)return a.actorId<b.actorId;return a.actionCode<b.actionCode;};
std::sort(out.begin(),out.end(),less);for(std::size_t i=1;i<out.size();++i)if(!less(out[i-1],out[i])){out.clear();return EBridgeStatus::DuplicateCommandKey;}return EBridgeStatus::Ok;}
}
