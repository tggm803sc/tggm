using System.Diagnostics;
using System.Text.Json;

namespace Tgg.Engine.Studio;

internal static class StudioLocalQa
{
    private static readonly Dictionary<string, string> TaskLabels = new(StringComparer.Ordinal)
    {
        ["Running 018-richburg-north"] = "QA: Richburg north",
        ["Running 018-richburg-south"] = "QA: Richburg south",
        ["Running chester-market-keyboard"] = "QA: Chester Market"
    };
    internal sealed record Result(string Outcome, string ReceiptText, string Directory);

    private static void NeedLocalFile(string path)
    {
        if (!File.Exists(path) || File.GetAttributes(path).HasFlag(FileAttributes.ReparsePoint))
            throw new InvalidOperationException("The QA component is not part of this Studio package.");
    }

    internal static async Task<Result> Run(EnginePackage selected, bool watch, bool verify,
        IProgress<string>? progress, CancellationToken stop)
    {
        stop.ThrowIfCancellationRequested();
        var qa = Path.Combine(AppContext.BaseDirectory, "qa");
        if (!Directory.Exists(qa) || File.GetAttributes(qa).HasFlag(FileAttributes.ReparsePoint))
            throw new InvalidOperationException("This Studio package does not include local QA yet.");
        var node = Path.Combine(qa, "node.exe");
        var runner = Path.Combine(qa, "local-qa-engine-studio.mjs");
        foreach (var file in new[] { node, runner, Path.Combine(qa, "local-qa-auto-next.mjs") })
            NeedLocalFile(file);
        var browserPath = Path.Combine(qa, "browsers");
        if (!verify && (!Directory.Exists(browserPath) ||
            File.GetAttributes(browserPath).HasFlag(FileAttributes.ReparsePoint) ||
            !File.Exists(Path.Combine(qa, "node_modules", "playwright", "package.json"))))
            throw new InvalidOperationException("This package lacks its verified QA browser. No test was started.");

        var evidence = System.IO.Directory.CreateTempSubdirectory("tgg-studio-qa-").FullName;
        var start = new ProcessStartInfo(node) {
            WorkingDirectory = qa, UseShellExecute = false, CreateNoWindow = true,
            RedirectStandardInput = true, RedirectStandardOutput = true, RedirectStandardError = true
        };
        foreach (var arg in new[] { runner, selected.Root, selected.Commit, evidence,
            verify ? "verify-dry-run" : watch ? "headed" : "headless" })
            start.ArgumentList.Add(arg);
        foreach (var key in start.Environment.Keys.Where(k =>
            k.StartsWith("NODE_", StringComparison.OrdinalIgnoreCase) ||
            k.StartsWith("PLAYWRIGHT_", StringComparison.OrdinalIgnoreCase) ||
            k.StartsWith("TGG_", StringComparison.OrdinalIgnoreCase) ||
            k.Contains("PROXY", StringComparison.OrdinalIgnoreCase)).ToArray())
            start.Environment.Remove(key);
        start.Environment["PLAYWRIGHT_BROWSERS_PATH"] = browserPath;
        using var process = new Process { StartInfo = start };
        process.OutputDataReceived += (_, e) => {
            if (e.Data is not null && TaskLabels.TryGetValue(e.Data, out var title)) progress?.Report(title);
        };
        process.ErrorDataReceived += (_, _) => {}; // Do not relay child output to the normal game.
        if (!process.Start()) throw new InvalidOperationException("Studio could not start the isolated QA component.");
        process.BeginOutputReadLine();
        process.BeginErrorReadLine();
        using var deadline = CancellationTokenSource.CreateLinkedTokenSource(stop);
        deadline.CancelAfter(verify ? TimeSpan.FromSeconds(30) : TimeSpan.FromMinutes(38));
        var exit = process.WaitForExitAsync();
        try { await exit.WaitAsync(deadline.Token); }
        catch (OperationCanceledException)
        {
            try { await process.StandardInput.WriteLineAsync("stop"); }
            catch (IOException) {}
            if (await Task.WhenAny(exit, Task.Delay(TimeSpan.FromSeconds(10))) != exit)
            {
                try { if (!process.HasExited) process.Kill(entireProcessTree: true); }
                catch (InvalidOperationException) {}
                await exit.WaitAsync(TimeSpan.FromSeconds(5));
                throw new OperationCanceledException("The isolated tester stopped without a complete receipt.");
            }
            await exit;
        }

        var receiptPath = Path.Combine(evidence, "receipt.json");
        if (!File.Exists(receiptPath) || new FileInfo(receiptPath).Length is < 2 or > 64_000)
        {
            if (deadline.IsCancellationRequested) throw new OperationCanceledException("The isolated test was stopped.");
            throw new InvalidOperationException("QA did not produce a matching receipt. Nothing was verified.");
        }
        var text = await File.ReadAllTextAsync(receiptPath);
        using var receipt = JsonDocument.Parse(text);
        if (receipt.RootElement.GetProperty("schema").GetString() != "tgg-world-local-qa/v1" ||
            receipt.RootElement.GetProperty("buildId").GetString() != selected.Commit)
            throw new InvalidDataException("The local QA receipt did not match the selected build.");
        var outcome = receipt.RootElement.GetProperty("outcome").GetString();
        var expectedExit = outcome switch {
            "pass" when !verify && !deadline.IsCancellationRequested => 0,
            "dry-run" when verify && !deadline.IsCancellationRequested => 0,
            "fail" when !verify => 1,
            "stopped" when !verify => 2,
            _ => -1
        };
        if (process.ExitCode != expectedExit || outcome is null)
            throw new InvalidDataException("The isolated QA process did not complete consistently.");
        return new Result(outcome, text, evidence);
    }
}
