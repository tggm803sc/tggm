using System.IO.Compression;
using System.Net;
using System.Net.Http.Headers;
using System.Security.Cryptography;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace Tgg.Engine.Studio;

// The release operator supplies this local receipt from a verified build. The
// remote host supplies bytes only; it cannot choose what Studio installs.
internal static class StudioBandwidth
{
    private const int Limit = 512 * 1024 * 1024;
    private const string Stamp = "tgg-desktop-build.json";
    private static readonly Regex Digest = new(@"\A[0-9a-f]{64}\z");
    private static readonly Regex Commit = new(@"\A[0-9a-f]{40}\z");
    private static readonly HttpClient Client = new(new HttpClientHandler { AllowAutoRedirect = false })
        { Timeout = TimeSpan.FromSeconds(20) };
    private static readonly JsonSerializerOptions Json = new() { PropertyNameCaseInsensitive = true };
    internal sealed record Entry(string Path, string Sha256, long Bytes);
    internal sealed record Receipt(string BaseCommit, string TargetCommit, string BlobBaseUrl, Entry[] Files);
    private static string Root => Path.Combine(AppContext.BaseDirectory, "studio-updates");
    internal static string ApprovalPath => Path.Combine(Root, "approved-delivery.json");

    private static void Require(bool condition, string message)
    {
        if (!condition) throw new InvalidDataException(message);
    }

    private static bool SafePath(string path) =>
        path.Length is > 0 and < 240 && path.Split('/').All(part =>
            part.Length > 0 && part != "." && part != ".." &&
            !part.EndsWith('.') && !part.EndsWith(' ') &&
            !part.Any(c => c < 32 || "<>:\"\\|?*".Contains(c)) &&
            !Regex.IsMatch(part, @"\A(?:CON|PRN|AUX|NUL|COM[0-9¹²³]|LPT[0-9¹²³])(?:\.|\z)", RegexOptions.IgnoreCase)) &&
        !new[] { ".exe", ".dll", ".msi", ".ps1", ".bat", ".cmd", ".com", ".scr" }
            .Contains(Path.GetExtension(path), StringComparer.OrdinalIgnoreCase);

    internal static Receipt Parse(byte[] json)
    {
        Require(json.Length is > 0 and <= 4 * 1024 * 1024, "Invalid delivery receipt size.");
        var receipt = JsonSerializer.Deserialize<Receipt>(json, Json) ??
            throw new InvalidDataException("Missing delivery receipt.");
        Require(Commit.IsMatch(receipt.BaseCommit ?? "") && Commit.IsMatch(receipt.TargetCommit ?? "") &&
            receipt.BaseCommit != receipt.TargetCommit, "Invalid build pair.");
        Require(Uri.TryCreate(receipt.BlobBaseUrl, UriKind.Absolute, out var origin) &&
            origin.Scheme == "https" && origin.UserInfo == "" && origin.Fragment == "" &&
            origin.Query == "" && origin.AbsolutePath.EndsWith('/'), "The approved file host must use HTTPS.");
        Require(receipt.Files is { Length: > 0 and <= 12000 }, "Invalid delivery file count.");
        var names = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        long total = 0;
        foreach (var item in receipt.Files!)
        {
            Require(item is not null && SafePath(item.Path ?? "") && Digest.IsMatch(item.Sha256 ?? "") &&
                item.Bytes is >= 0 and <= Limit, "Invalid delivery file.");
            Require(names.Add(item!.Path), "Duplicate delivery file.");
            total += item.Bytes;
            Require(total <= Limit, "Delivery exceeds content size limit.");
        }
        Require(receipt.Files!.Any(x => x.Path == Stamp && x.Bytes <= 8192) &&
            receipt.Files.Any(x => x.Path == "world.html") &&
            receipt.Files.Any(x => x.Path == "game-studio/index.html"), "Delivery is incomplete.");
        return receipt;
    }

    private static bool Valid(Stream input, Entry entry)
    {
        if (input.Length != entry.Bytes) return false;
        var hash = SHA256.HashData(input);
        input.Position = 0;
        return CryptographicOperations.FixedTimeEquals(hash, Convert.FromHexString(entry.Sha256));
    }

    internal static async Task Fetch(HttpClient client, Uri url, string partial, Entry entry, CancellationToken ct)
    {
        long offset = File.Exists(partial) ? new FileInfo(partial).Length : 0;
        if (File.Exists(partial) && offset == entry.Bytes)
        {
            using (var done = File.OpenRead(partial)) if (Valid(done, entry)) return;
            File.Delete(partial);
            offset = 0;
        }
        Require(offset <= entry.Bytes, "Partial file exceeds approved size.");
        using var request = new HttpRequestMessage(HttpMethod.Get, url);
        if (offset > 0) request.Headers.Range = new RangeHeaderValue(offset, null);
        using var deadline = CancellationTokenSource.CreateLinkedTokenSource(ct);
        deadline.CancelAfter(TimeSpan.FromMinutes(4));
        using var response = await client.SendAsync(request, HttpCompletionOption.ResponseHeadersRead, deadline.Token);
        if (response.StatusCode == HttpStatusCode.PartialContent)
        {
            var range = response.Content.Headers.ContentRange;
            Require(offset > 0 && range?.Unit == "bytes" && range.From == offset &&
                range.To == entry.Bytes - 1 && range.Length == entry.Bytes, "Invalid resume response.");
        }
        else
        {
            Require(response.StatusCode == HttpStatusCode.OK, "Approved file is unavailable.");
            offset = 0; // Server ignored Range. Start over instead of appending.
        }
        Require(response.Content.Headers.ContentEncoding.Count == 0, "Unexpected file encoding.");
        Require(response.Content.Headers.ContentLength is null ||
            response.Content.Headers.ContentLength == entry.Bytes - offset, "Unexpected file length.");
        await using (var output = new FileStream(partial, offset > 0 ? FileMode.Append : FileMode.Create,
            FileAccess.Write, FileShare.None))
        {
            Require(output.Length == offset, "Partial changed while downloading.");
            await using var input = await response.Content.ReadAsStreamAsync(deadline.Token);
            var buffer = new byte[65536];
            int count;
            while ((count = await input.ReadAsync(buffer.AsMemory(), deadline.Token)) != 0)
            {
                Require(offset + count <= entry.Bytes, "Download exceeded approved size.");
                await output.WriteAsync(buffer.AsMemory(0, count), deadline.Token);
                offset += count;
            }
        }
        Require(offset == entry.Bytes, "Download interrupted. It can resume.");
        using (var verified = File.OpenRead(partial)) if (Valid(verified, entry)) return;
        File.Delete(partial);
        throw new InvalidDataException("Downloaded file did not match the trusted receipt.");
    }

    internal static async Task<string?> Prepare(EnginePackage original, CancellationToken ct)
    {
        if (!File.Exists(ApprovalPath)) return null;
        byte[] json;
        using (var approval = File.OpenRead(ApprovalPath))
        {
            Require(approval.Length is > 0 and <= 4 * 1024 * 1024, "Invalid approval size.");
            json = new byte[(int)approval.Length];
            await approval.ReadExactlyAsync(json, ct);
        }
        var expected = Parse(json);
        var selected = StudioUpdates.Select(original);
        if (selected.Commit == expected.TargetCommit) return null;
        Require(selected.Commit == expected.BaseCommit, "Smaller package does not match the selected build. Use the verified full ZIP.");
        var working = Path.Combine(Root, "delivery-cache", expected.TargetCommit);
        Directory.CreateDirectory(working);
        // One receiver per target, including when several Studio windows are open.
        using var lease = new FileStream(Path.Combine(working, "receiver.lock"), FileMode.OpenOrCreate,
            FileAccess.ReadWrite, FileShare.None);
        var archive = Path.Combine(working, "verified-content.zip");
        using (var output = new FileStream(archive, FileMode.Create, FileAccess.Write, FileShare.None))
        using (var zip = new ZipArchive(output, ZipArchiveMode.Create))
        {
            foreach (var entry in expected.Files)
            {
                ct.ThrowIfCancellationRequested();
                var localPath = Path.Combine(selected.Root, entry.Path.Replace('/', Path.DirectorySeparatorChar));
                using var local = File.Exists(localPath) ? File.OpenRead(localPath) : null;
                var fresh = entry.Path == Stamp || local is null || !Valid(local, entry);
                if (fresh)
                {
                    var cached = Path.Combine(working, entry.Sha256 + ".partial");
                    await Fetch(Client, new Uri(new Uri(expected.BlobBaseUrl), entry.Sha256), cached, entry, ct);
                    using var downloaded = File.OpenRead(cached);
                    if (entry.Path == Stamp)
                    {
                        using var stamp = await JsonDocument.ParseAsync(downloaded, cancellationToken: ct);
                        Require(stamp.RootElement.GetProperty("commit").GetString() == expected.TargetCommit,
                            "The approved build stamp and downloaded content do not match.");
                        downloaded.Position = 0;
                    }
                    using var to = zip.CreateEntry(entry.Path, CompressionLevel.Fastest).Open();
                    await downloaded.CopyToAsync(to, ct);
                }
                else
                {
                    using var to = zip.CreateEntry(entry.Path, CompressionLevel.Fastest).Open();
                    await local!.CopyToAsync(to, ct);
                }
            }
        }
        ct.ThrowIfCancellationRequested();
        string digest;
        using (var zip = File.OpenRead(archive)) digest = Convert.ToHexString(SHA256.HashData(zip));
        return StudioUpdates.Stage(archive, digest, expectedSelected: selected.Commit, bundled: original,
            expectedApproval: SHA256.HashData(json));
    }
}
