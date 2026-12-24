#pragma once
// Portable contract kernel: no Unreal, personal-save or platform dependency.
// The native owner can wrap these functions in a UE module after the handoff.
#include <algorithm>
#include <cmath>
namespace tgg::wrestling::v1 {
struct Actor { int x{},z{},hp{100},momentum{},cooldown{};bool out{}; };
inline int sign(int value){return value<0?-1:1;}
inline bool ringOut(Actor& a) {
    if(a.out || (std::abs(a.x)<=4550 && std::abs(a.z)<=4550)) return false;
    a.out=true; return true;
}
inline void separate(Actor& a,Actor& b){
    const int dx=b.x-a.x,dz=b.z-a.z;
    if(std::abs(dx)>=900||std::abs(dz)>=900)return;
    const bool x=std::abs(dx)>=std::abs(dz);const int d=x?dx:dz, push=900-std::abs(d);
    (x?a.x:a.z)-=sign(d)*(push/2);
    (x?b.x:b.z)+=sign(d)*((push+1)/2);
}
inline bool finisher(Actor& a,Actor& b,int threshold,double damage,double cooldown){
    if(a.out||b.out||a.cooldown||a.momentum<threshold||std::abs(a.x-b.x)+std::abs(a.z-b.z)>1800)return false;
    b.hp=std::max(0,b.hp-int(std::lround(30*damage)));a.cooldown=int(std::lround(30*cooldown));a.momentum-=threshold;
    const bool x=std::abs(b.x-a.x)>=std::abs(b.z-a.z);(x?b.x:b.z)+=sign(x?b.x-a.x:b.z-a.z)*1800;
    if(!b.hp)b.out=true;
    return true;
}
}
