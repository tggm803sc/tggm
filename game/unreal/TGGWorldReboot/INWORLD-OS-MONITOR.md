# TGG In-World OS — native monitor preview contract

Original fictional OS for the Family House monitor. Header-only native Slate view + independently testable state. No external desktop, files, web or media control: the sample files, weather and studio take tracker are original synthetic in-game content; Notes is writable session memory only. No production map changes.

Include `TGGInWorldOS.h` from a world actor/QA controller (the existing Unreal module already depends on Slate and SlateCore).
```cpp
auto State = MakeShared<TGGInWorldOS::FState>();
TSharedRef<SWidget> Monitor = TGGInWorldOS::CreateMonitor(State);
State->SetClockMinutes(7*60 + 45);
State->Apply(TGGInWorldOS::ECommand::NextApp);
State->Apply(TGGInWorldOS::ECommand::Action);
State->OpenApp(TGGInWorldOS::EApp::Notes);
State->AppendAscii('!');
```
Draw the same `Monitor` (640×346) to the monitor render target via your existing FWidgetRenderer; keep the same widget/state alive and redraw when commands or clock change. A physical keyboard must be routed by the owner to this **focused in-game monitor only**; no OS input injection, no shell calls. The widget's own focused key handling is F10 power, Esc/Home home, Left/Right or Tab previous/next app, Enter action, Backspace erase and ASCII note editing. Buttons act on the same shared state. A render target by itself does not grant player input focus; bind explicitly in the current QA/controller and release it before normal movement. Caller owns rendering, actor mapping, controller bindings and eventual release gating. Do not bind keys globally or write live player saves.

State inspectable: `GetScreenIndex()` returns 0 off, 1 home, 2 Notes, 3 Files, 4 Studio, 5 Weather. `GetClock()`, `GetNote()`, `GetFileIndex()`, `GetStudioTake()`, `GetWeatherIndex()`, `IsPowered()`. Power returns to desktop on wake; note survives only this state object's session (not a real computer). Clock receives in-game minutes from caller, not desktop time. Verify only with synthetic note data.

Portable proof (cloud/local Linux): 
```bash
g++ -std=c++17 -Wall -Wextra -Wpedantic -Werror \
  -I game/unreal/TGGWorldReboot/Source/TGGWorldReboot \
  tools/star-native-authored-assets/test_inworld_os_state.cpp -o /tmp/tgg-inworld-os-state-test
/tmp/tgg-inworld-os-state-test
```
This covers home/app selection, note edits, cap/security, fake file/weather cycles, studio state, power and game clock. It is not an Unreal compile or visual certification; native compile/render/input proof must occur separately under explicit QA flags.
