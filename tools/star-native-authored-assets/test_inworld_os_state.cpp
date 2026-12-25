#include "TGGInWorldOSState.h"
#include <cassert>
#include <iostream>
using namespace TGGInWorldOS;
int main()
{
    FState S;
    assert(S.IsPowered() && S.IsHome() && S.GetScreenIndex() == 1);
    assert(S.GetClock()=="07:42");
    S.SetClockMinutes(1443); assert(S.GetClock()=="00:03");
    S.SetClockMinutes(-1); assert(S.GetClock()=="23:59");
    S.SetClockMinutes(7*60+45); assert(S.GetClock()=="07:45");
    assert(!S.AppendAscii('a')); // Home not editable.
    assert(S.Apply(ECommand::PreviousApp) && S.GetSelectedApp()==EApp::Weather);
    assert(S.Apply(ECommand::NextApp) && S.GetSelectedApp()==EApp::Notes);
    assert(S.Apply(ECommand::Action) && !S.IsHome() && S.GetScreenIndex()==2);
    const auto Before=S.GetNote();
    assert(S.AppendAscii('a') && S.GetNote()==Before+"a");
    assert(S.Apply(ECommand::Erase) && S.GetNote()==Before);
    assert(!S.AppendAscii(static_cast<char>(0x1b)) && !S.AppendAscii(static_cast<char>(0xff)));
    assert(S.Apply(ECommand::Action) && S.GetNote()==Before+"\n");
    while (S.AppendAscii('x')) {}
    assert(S.GetNote().size()==220 && !S.AppendAscii('y'));
    assert(S.OpenApp(EApp::Files) && S.GetScreenIndex()==3);
    const auto F0=std::string(S.FileName());
    assert(!S.AppendAscii('a') && !S.Apply(ECommand::Erase));
    assert(S.Apply(ECommand::Action) && S.GetFileIndex()==1);
    assert(std::string(S.FileName())!=F0 && std::string(S.FileBody()).size()>0);
    S.Apply(ECommand::Action); S.Apply(ECommand::Action);
    assert(S.GetFileIndex()==0);
    assert(S.Apply(ECommand::NextApp) && S.GetScreenIndex()==4 && S.GetStudioTake()==1);
    assert(S.Apply(ECommand::Action) && S.GetStudioTake()==2);
    for(int i=0;i<98;++i)S.Apply(ECommand::Action);
    assert(S.GetStudioTake()==1);
    assert(S.Apply(ECommand::NextApp) && S.GetScreenIndex()==5 && S.GetWeatherIndex()==0);
    const auto W0=std::string(S.WeatherSummary());
    assert(S.Apply(ECommand::Action) && S.GetWeatherIndex()==1 && std::string(S.WeatherSummary())!=W0);
    S.Apply(ECommand::Action); S.Apply(ECommand::Action); assert(S.GetWeatherIndex()==0);
    assert(S.Apply(ECommand::Home) && S.GetScreenIndex()==1);
    assert(S.Apply(ECommand::Power) && !S.IsPowered() && S.GetScreenIndex()==0);
    const auto SavedNote=S.GetNote();
    assert(!S.Apply(ECommand::NextApp) && !S.AppendAscii('z') && !S.OpenApp(EApp::Notes));
    assert(S.GetNote()==SavedNote);
    assert(S.Apply(ECommand::Power) && S.IsPowered() && S.IsHome());
    assert(S.OpenApp(EApp::Notes) && S.GetNote()==SavedNote);
    assert(!S.OpenApp(static_cast<EApp>(99)));
    std::cout << "TGG_INWORLD_OS_PASS: home/app selection, clock wrap, note edit/cap, file cycle, studio take, forecast cycle, power and session isolation\n";
}
