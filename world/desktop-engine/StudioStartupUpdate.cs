using System.IO.Compression;
using System.Net;
using System.Net.Http.Headers;
using System.Security.Cryptography;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace Tgg.Engine.Studio;

internal sealed record ApprovedStudioBuild(string Commit, string Sha256, long Bytes, Uri Source);
internal static class StudioStartupUpdate
{
    private const long Limit = 512L * 1024 * 1024;
    private static string DirectoryPath => Path.Combine(AppContext.BaseDirectory, "studio-updates");
    private static string Approval => Path.Combine(DirectoryPath, "approved-content.json");
    private static readonly HttpClient Http = new(new HttpClientHandler
    {
        AllowAutoRedirect = false, UseCookies = false,
    }) { Timeout = TimeSpan.FromSeconds(20) };

    private static bool ApprovedSource(Uri u) =>
        u.IsAbsoluteUri && u.Scheme == Uri.UriSchemeHttps && u.IsDefaultPort &&
        u.Host.Equals("github.com", StringComparison.OrdinalIgnoreCase) &&
        string.IsNullOrEmpty(u.UserInfo) && string.IsNullOrEmpty(u.Query) &&
        string.IsNullOrEmpty(u.Fragment) &&
        Regex.IsMatch(u.AbsolutePath, @"\A/tggm803sc/tggm/releases/download/[A-Za-z0-9._-]+/TGG-Engine-Studio-Content\.zip\z");

    private static bool DeliveryHost(Uri u) =>
        u.IsAbsoluteUri && u.Scheme == Uri.UriSchemeHttps && u.IsDefaultPort &&
        string.IsNullOrEmpty(u.UserInfo) && string.IsNullOrEmpty(u.Fragment) &&
        (ApprovedSource(u) || u.Host.Equals("release-assets.githubusercontent.com", StringComparison.OrdinalIgnoreCase)
            || u.Host.Equals("objects.githubusercontent.com", StringComparison.OrdinalIgnoreCase));

    internal static ApprovedStudioBuild ReadApproval(string path)
    {
        using var file = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.Read);
        if (file.Length is < 1 or > 4096) throw new InvalidDataException("Invalid update approval size.");
        using var doc = JsonDocument.Parse(file);
        var root = doc.RootElement;
        var commit = root.GetProperty("commit").GetString() ?? "";
        var hash = root.GetProperty("sha256").GetString() ?? "";
        var bytes = root.GetProperty("bytes").GetInt64();
        if (!Regex.IsMatch(commit, @"\A[0-9a-f]{40}\z") ||
            !Regex.IsMatch(hash, @"\A[0-9a-fA-F]{64}\z") || bytes is < 1 or > Limit ||
            !Uri.TryCreate(root.GetProperty("url").GetString(), UriKind.Absolute, out var source) ||
            !ApprovedSource(source))
            throw new InvalidDataException("Update approval must pin an official GitHub content package.");
        return new ApprovedStudioBuild(commit, hash.ToLowerInvariant(), bytes, source);
    }

    internal static async Task<string?> CheckAndStage(EnginePackage running, CancellationToken cancellationToken)
    {
        if (!File.Exists(Approval)) return null;
        var selection = StudioUpdates.SelectionStamp();
        var approval = ReadApproval(Approval);
        if (approval.Commit == running.Commit || StudioUpdates.Select(running).Commit == approval.Commit) return null;
        Directory.CreateDirectory(DirectoryPath);
        using var gate = new FileStream(Path.Combine(DirectoryPath, "download.lock"), FileMode.OpenOrCreate, FileAccess.Write, FileShare.None);
        using var bound = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
        bound.CancelAfter(TimeSpan.FromMinutes(2));
        var token = bound.Token;
        var partial = Path.Combine(DirectoryPath, approval.Sha256 + ".part");
        var offset = File.Exists(partial) ? new FileInfo(partial).Length : 0;
        if (offset > approval.Bytes) { File.Delete(partial); offset = 0; }

        if (offset < approval.Bytes)
        {
            using var response = await Get(approval.Source, offset, token).ConfigureAwait(false);
            var append = response.StatusCode == HttpStatusCode.PartialContent;
            if (append)
            {
                var range = response.Content.Headers.ContentRange;
                if (offset == 0 || range?.Unit != "bytes" || range.From != offset ||
                    range.To != approval.Bytes - 1 || range.Length != approval.Bytes)
                    throw new InvalidDataException("The server supplied an unexpected resume range.");
            }
            else if (response.StatusCode != HttpStatusCode.OK)
                throw new IOException("The approved update is not available.");
            var remaining = approval.Bytes - (append ? offset : 0);
            if (response.Content.Headers.ContentLength is long size && size != remaining)
                throw new InvalidDataException("Unexpected update response size.");
            await using var target = new FileStream(partial, append ? FileMode.Append : FileMode.Create,
                FileAccess.Write, FileShare.None, 65536, FileOptions.Asynchronous);
            await using var source = await response.Content.ReadAsStreamAsync(token).ConfigureAwait(false);
            var buffer = new byte[65536];
            int count;
            while ((count = await source.ReadAsync(buffer.AsMemory(), token).ConfigureAwait(false)) != 0)
            {
                remaining -= count;
                if (remaining < 0) throw new InvalidDataException("Update exceeded its pinned size.");
                await target.WriteAsync(buffer.AsMemory(0, count), token).ConfigureAwait(false);
            }
            if (remaining != 0) throw new IOException("Download stopped early; it can resume on the next launch.");
        }

        using (var archive = File.OpenRead(partial))
        {
            if (archive.Length != approval.Bytes ||
                !CryptographicOperations.FixedTimeEquals(SHA256.HashData(archive), Convert.FromHexString(approval.Sha256)))
            {
                archive.Dispose();
                File.Delete(partial);
                throw new InvalidDataException("Downloaded update did not match the approved checksum.");
            }
            archive.Position = 0;
            using var zip = new ZipArchive(archive, ZipArchiveMode.Read, leaveOpen: true);
            var stamp = zip.GetEntry("tgg-desktop-build.json");
            if (stamp is null || stamp.Length is < 1 or > 4096) throw new InvalidDataException("Downloaded update is missing a valid stamp.");
            using var stampReader = stamp.Open();
            using var doc = JsonDocument.Parse(stampReader);
            if (doc.RootElement.GetProperty("commit").GetString() != approval.Commit)
                throw new InvalidDataException("Downloaded update is a different revision.");
        }
        token.ThrowIfCancellationRequested();
        if (!File.Exists(Approval) || ReadApproval(Approval) != approval) return null;
        var staged = StudioUpdates.StageApproved(partial, approval.Sha256, selection);
        if (staged is not null) File.Delete(partial);
        return staged;
    }

    private static async Task<HttpResponseMessage> Get(Uri uri, long offset, CancellationToken token)
    {
        for (var hop = 0; hop < 4; hop++)
        {
            if (!DeliveryHost(uri)) throw new InvalidDataException("The update redirected outside the approved delivery hosts.");
            using var request = new HttpRequestMessage(HttpMethod.Get, uri);
            if (offset != 0) request.Headers.Range = new RangeHeaderValue(offset, null);
            var response = await Http.SendAsync(request, HttpCompletionOption.ResponseHeadersRead, token).ConfigureAwait(false);
            if ((int)response.StatusCode is not (301 or 302 or 303 or 307 or 308)) return response;
            var location = response.Headers.Location;
            response.Dispose();
            if (location is null || !Uri.TryCreate(uri, location, out var next))
                throw new InvalidDataException("Update download has an invalid redirect.");
            uri = next;
        }
        throw new InvalidDataException("Update download redirected too many times.");
    }
}
