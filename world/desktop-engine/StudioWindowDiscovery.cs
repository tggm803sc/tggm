namespace Tgg.Engine.Studio;

internal enum StudioRoomObservation { NotChecked, Checking, OtherPage, Missing, Closed, Open, Unconfirmed, TimedOut }

internal static class StudioWindowDiscovery
{
    internal const string VirtualHost = "tgg-engine-studio.local";
    internal const string WindowName = "TggEngineStudioWindow";
    internal const string WindowAccessibleName = "TGG Engine Studio 2027";
    internal const string WebViewName = "TggGameStudioWebView";
    internal const string WebViewAccessibleName = "TGG Game Studio workspace";
    internal const string StatusName = "TggStudioDiscoveryStatus";
    internal const string StatusAccessibleName = "TGG Studio readiness and Shared Test Room status";

    // This returns only a local enum. It does not send web messages, read
    // the game frame, access desktop windows, or expose an invitation URL.
    internal const string RoomProbeScript = """
        (() => {
          if (location.pathname !== '/game-studio/index.html') return 'other-page';
          const marker = document.getElementById('shared-test-room');
          if (!marker?.matches('[data-beta-room]')) return 'room-missing';
          const room = marker.querySelector('.beta-game');
          if (!room) return 'room-missing';
          return room.hidden ? 'room-closed' : 'room-open';
        })()
        """;

    internal static bool IsStudioDocument(Uri? document) =>
        document is { IsAbsoluteUri: true, Scheme: "https", IsDefaultPort: true,
            AbsolutePath: "/game-studio/index.html" } &&
        document.Host.Equals(VirtualHost, StringComparison.OrdinalIgnoreCase) &&
        string.IsNullOrEmpty(document.UserInfo) && string.IsNullOrEmpty(document.Query);

    internal static StudioRoomObservation ParseResult(string? result) => result switch
    {
        "\"other-page\"" => StudioRoomObservation.OtherPage,
        "\"room-missing\"" => StudioRoomObservation.Missing,
        "\"room-closed\"" => StudioRoomObservation.Closed,
        "\"room-open\"" => StudioRoomObservation.Open,
        _ => StudioRoomObservation.Unconfirmed
    };

    internal static string Summary(bool ready, StudioRoomObservation room, bool unavailable = false)
    {
        if (unavailable) return "Native Studio unavailable · room not verified";
        if (!ready) return "Native Studio starting · room not verified";
        return "Native Studio ready · " + (room switch {
            StudioRoomObservation.Checking => "checking the Shared Test Room",
            StudioRoomObservation.OtherPage => "not on the Game Studio page",
            StudioRoomObservation.Missing => "Shared Test Room not found",
            StudioRoomObservation.Closed => "Shared Test Room ready to open",
            StudioRoomObservation.Open => "Shared Test Room panel open · gameplay not verified",
            StudioRoomObservation.TimedOut => "local room check timed out · desktop connection not tested",
            _ => "room not verified"
        });
    }

    internal static bool ContractHolds() =>
        IsStudioDocument(new Uri("https://tgg-engine-studio.local/game-studio/index.html#shared-test-room")) &&
        !IsStudioDocument(new Uri("https://example.invalid/game-studio/index.html")) &&
        !IsStudioDocument(new Uri("https://tgg-engine-studio.local/world.html")) &&
        !IsStudioDocument(new Uri("https://tgg-engine-studio.local/game-studio/index.html?beta-room=redacted")) &&
        ParseResult("\"room-closed\"") == StudioRoomObservation.Closed &&
        ParseResult("\"room-open\"") == StudioRoomObservation.Open &&
        ParseResult("\"anything-else\"") == StudioRoomObservation.Unconfirmed &&
        Summary(false, StudioRoomObservation.Open).Contains("room not verified", StringComparison.Ordinal) &&
        Summary(true, StudioRoomObservation.Open).Contains("gameplay not verified", StringComparison.Ordinal) &&
        Summary(true, StudioRoomObservation.TimedOut).Contains("desktop connection not tested", StringComparison.Ordinal);
}
