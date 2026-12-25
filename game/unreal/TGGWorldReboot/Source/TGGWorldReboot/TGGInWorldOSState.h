#pragma once
// Pure state for the fictional TGG in-world operating system. No OS, network or file calls.
#include <array>
#include <string>

namespace TGGInWorldOS
{
enum class EApp { Notes = 0, Files = 1, Studio = 2, Weather = 3 };
enum class ECommand { NextApp, PreviousApp, Home, Power, Action, Erase };

class FState
{
public:
    bool IsPowered() const { return bPowered; }
    bool IsHome() const { return bHome; }
    EApp GetSelectedApp() const { return Selected; }
    int GetScreenIndex() const { return !bPowered ? 0 : bHome ? 1 : 2 + static_cast<int>(Selected); }
    int GetClockMinutes() const { return ClockMinutes; }
    int GetFileIndex() const { return FileIndex; }
    int GetStudioTake() const { return StudioTake; }
    int GetWeatherIndex() const { return WeatherIndex; }
    const std::string& GetNote() const { return Note; }

    // Clock is supplied by game-time, never desktop time; wraps safely at midnight.
    void SetClockMinutes(int Minutes)
    {
        ClockMinutes = ((Minutes % 1440) + 1440) % 1440;
    }
    std::string GetClock() const
    {
        const int H = ClockMinutes / 60, M = ClockMinutes % 60;
        const char Text[6] = {
            static_cast<char>('0' + H / 10), static_cast<char>('0' + H % 10), ':',
            static_cast<char>('0' + M / 10), static_cast<char>('0' + M % 10), '\0'};
        return std::string(Text);
    }

    // Launch an app only while powered; selection and active app intentionally share an index.
    bool OpenApp(EApp App)
    {
        const int Index = static_cast<int>(App);
        if (!bPowered || Index < 0 || Index > 3) return false;
        Selected = App;
        bHome = false;
        return true;
    }
    // Writable local-session note, limited to printable ASCII + newline, max 220 bytes.
    bool AppendAscii(char Ch)
    {
        const unsigned char C = static_cast<unsigned char>(Ch);
        if (!bPowered || bHome || Selected != EApp::Notes || Note.size() >= 220 ||
            (C != '\n' && (C < 32 || C > 126))) return false;
        Note += Ch;
        return true;
    }
    bool Apply(ECommand Command)
    {
        if (Command == ECommand::Power)
        {
            bPowered = !bPowered;
            bHome = true; // Wake always returns to desktop; notes are session-local.
            return true;
        }
        if (!bPowered) return false;
        switch (Command)
        {
        case ECommand::Home:
            bHome = true;
            return true;
        case ECommand::NextApp:
            Selected = static_cast<EApp>((static_cast<int>(Selected) + 1) % 4);
            return true;
        case ECommand::PreviousApp:
            Selected = static_cast<EApp>((static_cast<int>(Selected) + 3) % 4);
            return true;
        case ECommand::Action:
            if (bHome) { bHome = false; return true; }
            switch (Selected)
            {
            case EApp::Notes: return AppendAscii('\n');
            case EApp::Files: FileIndex = (FileIndex + 1) % 3; return true;
            case EApp::Studio: StudioTake = StudioTake % 99 + 1; return true;
            case EApp::Weather: WeatherIndex = (WeatherIndex + 1) % 3; return true;
            }
            return false;
        case ECommand::Erase:
            if (bHome || Selected != EApp::Notes || Note.empty()) return false;
            Note.pop_back();
            return true;
        default:
            return false;
        }
    }

    static const char* AppName(EApp App)
    {
        switch (App)
        {
        case EApp::Notes: return "TGG Notes";
        case EApp::Files: return "TGG Files";
        case EApp::Studio: return "TGG Studio";
        case EApp::Weather: return "TGG Weather";
        default: return "";
        }
    }
    const char* FileName() const
    {
        static constexpr std::array<const char*, 3> Names = {
            "Jordan - studio plan.txt", "Family House - checklist.txt", "Meridian - ideas.txt"};
        return Names[static_cast<size_t>(FileIndex)];
    }
    const char* FileBody() const
    {
        static constexpr std::array<const char*, 3> Bodies = {
            "Plan a first studio session.\nArrange the beat and write a hook.",
            "Make bed. Get ready. Check messages.\nWalk through the house.",
            "Review the dashboard and interior.\nPrepare for a morning drive."};
        return Bodies[static_cast<size_t>(FileIndex)];
    }
    const char* WeatherSummary() const
    {
        static constexpr std::array<const char*, 3> Weather = {
            "CHESTER | 68 F | CLEAR", "CHESTER | 72 F | PARTLY CLOUDY", "CHESTER | 58 F | EVENING"};
        return Weather[static_cast<size_t>(WeatherIndex)];
    }
private:
    bool bPowered = true;
    bool bHome = true;
    EApp Selected = EApp::Notes;
    int ClockMinutes = 7 * 60 + 42;
    int FileIndex = 0;
    int StudioTake = 1;
    int WeatherIndex = 0;
    std::string Note = "Write a hook.\nFinish the first demo.";
};
}
