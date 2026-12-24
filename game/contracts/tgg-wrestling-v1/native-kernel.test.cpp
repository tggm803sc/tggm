#include "native-kernel.hpp"
#include <cstdlib>
#include <iostream>
using namespace tgg::wrestling::v1;
void check(bool b,const char* why){if(!b){std::cerr<<"FAIL "<<why<<"\n";std::exit(1);}std::cout<<"PASS "<<why<<"\n";}
int main(){
 Actor a{},b{};separate(a,b);check(b.x-a.x==900,"coincident collision");
 Actor edge{4550,0};check(!ringOut(edge),"edge in bounds");
 edge.x++;check(ringOut(edge),"over-rope elimination");check(!ringOut(edge),"single elimination");
 Actor attacker{3500,0,100,64},victim{4200,0};check(!finisher(attacker,victim,65,1.,1.),"insufficient momentum");
 attacker.momentum=65;check(finisher(attacker,victim,65,1.,1.)&&attacker.momentum==0&&victim.hp==70,"finisher transaction");
 check(ringOut(victim),"finisher sends opponent over rope");
}
