using System.Net;
using System.Net.Http.Headers;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;

namespace Tgg.Engine.Studio;

internal static class StudioBandwidthChecks
{
    private sealed class Responses(Func<HttpRequestMessage, HttpResponseMessage> respond) : HttpMessageHandler
    {
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken ct)
            => Task.FromResult(respond(request));
    }

    private static void Check(bool ok)
    {
        if (!ok) throw new InvalidOperationException("Bandwidth regression check failed.");
    }

    private static async Task Reject(Func<Task> operation)
    {
        try { await operation(); }
        catch (InvalidDataException) { return; }
        throw new InvalidOperationException("Invalid delivery was accepted.");
    }

    internal static async Task Run()
    {
        var bytes = Encoding.UTF8.GetBytes("trusted content for Studio");
        var digest = Convert.ToHexString(SHA256.HashData(bytes)).ToLowerInvariant();
        var file = new StudioBandwidth.Entry("world.html", digest, bytes.Length);
        var files = new[] { file, file with { Path = "game-studio/index.html" }, file with { Path = "tgg-desktop-build.json" } };
        var receipt = new StudioBandwidth.Receipt(new string('1', 40), new string('2', 40),
            "https://updates.example.invalid/blobs/", files);
        Check(StudioBandwidth.Parse(JsonSerializer.SerializeToUtf8Bytes(receipt)).Files.Length == 3);
        await Reject(() => { StudioBandwidth.Parse(JsonSerializer.SerializeToUtf8Bytes(receipt with
            { Files = [.. files, file with { Path = "../world.html" }] })); return Task.CompletedTask; });
        await Reject(() => { StudioBandwidth.Parse(JsonSerializer.SerializeToUtf8Bytes(receipt with
            { Files = [.. files, file with { Path = "WORLD.HTML" }] })); return Task.CompletedTask; });
        var dir = Directory.CreateTempSubdirectory("tgg-bandwidth-check-");
        var partial = Path.Combine(dir.FullName, "download.partial");
        var url = new Uri(receipt.BlobBaseUrl + digest);
        try
        {
            using (var first = new HttpClient(new Responses(_ =>
                new HttpResponseMessage(HttpStatusCode.OK) { Content = new ByteArrayContent(bytes[..5]) })))
            {
                // A declared partial length must be refused before any write.
                await Reject(() => StudioBandwidth.Fetch(first, url, partial, file, default));
                Check(!File.Exists(partial));
            }
            await File.WriteAllBytesAsync(partial, bytes[..5]);
            using (var resumed = new HttpClient(new Responses(request =>
            {
                Check(request.Headers.Range?.ToString() == "bytes=5-");
                var content = new ByteArrayContent(bytes[5..]);
                content.Headers.ContentRange = new ContentRangeHeaderValue(5, bytes.Length - 1, bytes.Length);
                return new HttpResponseMessage(HttpStatusCode.PartialContent) { Content = content };
            }))) await StudioBandwidth.Fetch(resumed, url, partial, file, default);
            Check((await File.ReadAllBytesAsync(partial)).SequenceEqual(bytes));
            await File.WriteAllBytesAsync(partial, bytes[..5]);
            using (var ignoresRange = new HttpClient(new Responses(_ =>
                new HttpResponseMessage(HttpStatusCode.OK) { Content = new ByteArrayContent(bytes) })))
                await StudioBandwidth.Fetch(ignoresRange, url, partial, file, default);
            Check((await File.ReadAllBytesAsync(partial)).SequenceEqual(bytes));
            File.Delete(partial);
            using (var corrupt = new HttpClient(new Responses(_ =>
                new HttpResponseMessage(HttpStatusCode.OK) { Content = new ByteArrayContent(new byte[bytes.Length]) })))
                await Reject(() => StudioBandwidth.Fetch(corrupt, url, partial, file, default));
            Check(!File.Exists(partial));
        }
        finally
        {
            File.Delete(partial);
            Directory.Delete(dir.FullName);
        }
    }
}
