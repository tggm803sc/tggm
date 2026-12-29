using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace Tgg.Engine.Studio;

// Shared closed, non-authorizing metadata handoff. No arbitrary text,
// selector, path, command, address, credential, or desktop target.
internal sealed record InputLabIntent(string Id, long Issued, long Expires)
{
    internal const string Schema = "tgg.input-lab.intent.v1";
    internal const string ReceiptSchema = "tgg.input-lab.receipt.v1";
    internal const string Action = "own-window-fixed-sample";
    internal const long TicketLifetime = 300_000;
    private static readonly string[] IntentFields = ["schema", "id", "action", "issued_ms", "expires_ms"];
    private static readonly string[] ReceiptFields = ["schema", "id", "action", "issued_ms", "expires_ms",
        "allowed_ms", "completed_ms", "state", "value_match", "invoke_confirmed", "render_pixel_changed"];

    internal static long Now => DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
    private static bool Exact(JsonElement root, string[] fields)
    {
        if (root.ValueKind != JsonValueKind.Object) return false;
        var entries = root.EnumerateObject().Select(p => p.Name).ToArray();
        return entries.Length == fields.Length && entries.ToHashSet(StringComparer.Ordinal).SetEquals(fields);
    }

    private static bool MatchString(JsonElement root, string key, string expected) =>
        root.TryGetProperty(key, out var value) && value.ValueKind == JsonValueKind.String && value.GetString() == expected;

    private static bool Number(JsonElement root, string key, out long value)
    {
        value = 0;
        return root.TryGetProperty(key, out var n) && n.ValueKind == JsonValueKind.Number && n.TryGetInt64(out value)
            && value is >= 0 and <= 9_007_199_254_740_991;
    }

    internal bool IsCurrent(long now) => Issued <= now && now < Expires && Expires > Issued && Expires - Issued <= TicketLifetime;

    internal static InputLabIntent? Parse(string text, long now)
    {
        if (Encoding.UTF8.GetByteCount(text) > 1024 || text.Contains('\\')) return null;
        try
        {
            using var doc = JsonDocument.Parse(text);
            var r = doc.RootElement;
            if (!Exact(r, IntentFields) || !MatchString(r, "schema", Schema) || !MatchString(r, "action", Action)
                || !r.TryGetProperty("id", out var id) || id.ValueKind != JsonValueKind.String
                || id.GetString()?.Length != 32 || !Regex.IsMatch(id.GetString() ?? "", "^[a-f0-9]{32}$")
                || !Number(r, "issued_ms", out long issued) || !Number(r, "expires_ms", out long expires))
                return null;
            var ticket = new InputLabIntent(id.GetString()!, issued, expires);
            return ticket.IsCurrent(now) ? ticket : null;
        }
        catch (JsonException) { return null; }
    }

    internal string ToJson() => JsonSerializer.Serialize(new { schema = Schema, id = Id, action = Action,
        issued_ms = Issued, expires_ms = Expires });

    internal string? MakeReceipt(long allowed, long completed)
    {
        // Only the actual lab proof calls this after value/read, invoke and
        // renderer verification. The metadata is not an authenticated remote attestation.
        if (!IsCurrent(allowed) || completed < allowed || completed - allowed >= 30_000 || completed >= Expires) return null;
        return JsonSerializer.Serialize(new { schema = ReceiptSchema, id = Id, action = Action,
            issued_ms = Issued, expires_ms = Expires, allowed_ms = allowed, completed_ms = completed,
            state = "passed", value_match = true, invoke_confirmed = true, render_pixel_changed = true });
    }

    internal bool MatchesReceipt(string text, long now)
    {
        if (Encoding.UTF8.GetByteCount(text) > 1500 || text.Contains('\\')) return false;
        try
        {
            using var doc = JsonDocument.Parse(text);
            var r = doc.RootElement;
            if (!Exact(r, ReceiptFields) || !MatchString(r, "schema", ReceiptSchema) || !MatchString(r, "id", Id)
                || !MatchString(r, "action", Action) || !MatchString(r, "state", "passed")
                || !Number(r, "issued_ms", out long issued) || issued != Issued
                || !Number(r, "expires_ms", out long expires) || expires != Expires
                || !Number(r, "allowed_ms", out long allowed) || !Number(r, "completed_ms", out long completed))
                return false;
            return IsCurrent(allowed) && completed >= allowed && completed - allowed < 30_000 && completed < Expires
                && completed <= now && now <= Expires + TicketLifetime
                && r.GetProperty("value_match").ValueKind == JsonValueKind.True
                && r.GetProperty("invoke_confirmed").ValueKind == JsonValueKind.True
                && r.GetProperty("render_pixel_changed").ValueKind == JsonValueKind.True;
        }
        catch (JsonException) { return false; }
    }

    internal static bool ContractHolds()
    {
        const long now = 1_800_000_000_000;
        var t = new InputLabIntent("1234567890abcdef1234567890abcdef", now, now + TicketLifetime);
        string json = t.ToJson(), receipt = t.MakeReceipt(now + 20, now + 100)!;
        return Parse(json, now) == t && Parse(json, now - 1) is null && Parse(json, t.Expires) is null
            && Parse(json.Replace("\"action\":", "\"extra\":0,\"action\":"), now) is null
            && Parse(json.Replace("\"action\":", "\"schema\":\"wrong\",\"action\":"), now) is null
            && Parse(json.Replace(Action, "arbitrary-target"), now) is null
            && t.MatchesReceipt(receipt, now + 100)
            && !t.MatchesReceipt(receipt.Replace("1234567890abcdef1234567890abcdef", "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"), now + 100)
            && !t.MatchesReceipt(receipt.Replace("\"value_match\":true", "\"value_match\":false"), now + 100)
            && !t.MatchesReceipt(receipt, t.Expires + TicketLifetime + 1)
            && t.MakeReceipt(now + 1, now + 30_001) is null;
    }
}
