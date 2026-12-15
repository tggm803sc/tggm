using System.IO.Compression;
using System.Security.Cryptography;
using System.Text.RegularExpressions;

namespace Tgg.Engine.Studio;

internal static class StudioUpdates
{
    private const long MaxBytes = 512L * 1024 * 1024;
    private static string Root => Path.Combine(AppContext.BaseDirectory, "studio-updates");
    private static string Active => Path.Combine(Root, "selected.txt");
    private static string Version(string commit) => Path.Combine(Root, "revisions", commit);
    private static bool Sha(string? value) => value is not null && Regex.IsMatch(value, @"\A[0-9a-f]{40}\z");

    internal static EnginePackage Select(EnginePackage bundled)
    {
        try
        {
            var commit = File.ReadAllText(Active).Trim();
            if (!Sha(commit)) return bundled;
            var update = EnginePackage.Read(Version(commit));
            return update.Commit == commit ? update : bundled;
        }
        catch (Exception ex) when (ex is InvalidDataException || ex is IOException or UnauthorizedAccessException or
            System.Text.Json.JsonException or InvalidOperationException or KeyNotFoundException)
        {
            return bundled;
        }
    }

    private static Mutex SelectionLock() => new(false,
        "Local\\TggStudioSelection-" + Convert.ToHexString(SHA256.HashData(
            System.Text.Encoding.UTF8.GetBytes(Root.ToUpperInvariant()))));

    private static void Lock(Mutex mutex)
    {
        try
        {
            if (!mutex.WaitOne(TimeSpan.FromSeconds(10))) throw new IOException("Studio updater is busy.");
        }
        catch (AbandonedMutexException) { } // Ownership is acquired; revalidate selection.
    }

    internal static void Rollback()
    {
        using var mutex = SelectionLock();
        Lock(mutex);
        try
        {
            if (!Directory.Exists(Root)) return;
            File.Delete(StudioBandwidth.ApprovalPath);
            File.Delete(Active);
        }
        finally { mutex.ReleaseMutex(); }
    }

    internal static void VerifyApproval(string path, byte[] expected)
    {
        using var receipt = File.OpenRead(path);
        if (receipt.Length > 4 * 1024 * 1024 ||
            !CryptographicOperations.FixedTimeEquals(SHA256.HashData(receipt), expected))
            throw new IOException("Owner approval changed. Nothing was switched.");
    }

    internal static string Stage(string archivePath, string digest, string? expectedSelected = null, EnginePackage? bundled = null, byte[]? expectedApproval = null)
    {
        if (!Regex.IsMatch(digest, @"\A[0-9a-fA-F]{64}\z"))
            throw new InvalidDataException("Enter the 64-character SHA-256 from the trusted build receipt.");
        using var input = new FileStream(archivePath, FileMode.Open, FileAccess.Read, FileShare.Read);
        if (input.Length is < 1 or > MaxBytes)
            throw new InvalidDataException("The update archive is too large or empty.");
        if (!CryptographicOperations.FixedTimeEquals(SHA256.HashData(input), Convert.FromHexString(digest)))
            throw new InvalidDataException("Update checksum did not match. Nothing changed.");
        input.Position = 0;
        Directory.CreateDirectory(Path.Combine(Root, "revisions"));
        var staging = Path.Combine(Root, "pending-" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(staging);
        try
        {
            using var zip = new ZipArchive(input, ZipArchiveMode.Read, leaveOpen: true);
            if (zip.Entries.Count is < 1 or > 12000)
                throw new InvalidDataException("Unexpected update file count.");
            var prefix = Path.GetFullPath(staging) + Path.DirectorySeparatorChar;
            long total = 0;
            foreach (var entry in zip.Entries)
            {
                var path = entry.FullName.Replace('\\', '/');
                var names = path.TrimEnd('/').Split('/');
                if (names.Any(part => part is "" or "." or ".." ||
                    part.EndsWith('.') || part.EndsWith(' ') ||
                    part.IndexOfAny(Path.GetInvalidFileNameChars()) >= 0 ||
                    Regex.IsMatch(part, @"\A(?:CON|PRN|AUX|NUL|COM[0-9¹²³]|LPT[0-9¹²³])(?:\.|\z)", RegexOptions.IgnoreCase)))
                    throw new InvalidDataException("Unsafe update file path.");
                var dest = Path.GetFullPath(Path.Combine(staging, Path.Combine(names)));
                if (!dest.StartsWith(prefix, StringComparison.OrdinalIgnoreCase))
                    throw new InvalidDataException("Unexpected update destination.");
                if (path.EndsWith('/')) continue;
                if (Path.GetExtension(dest).ToLowerInvariant() is ".exe" or ".dll" or ".msi" or ".ps1" or ".bat" or ".cmd" or ".com")
                    throw new InvalidDataException("A content update cannot replace Windows programs.");
                total = checked(total + entry.Length);
                if (total > MaxBytes) throw new InvalidDataException("Unpacked update is too large.");
                Directory.CreateDirectory(Path.GetDirectoryName(dest)!);
                using var writer = new FileStream(dest, FileMode.CreateNew, FileAccess.Write, FileShare.None);
                using var reader = entry.Open();
                var buffer = new byte[65536];
                long written = 0;
                for (int count; (count = reader.Read(buffer, 0, buffer.Length)) != 0;)
                {
                    written += count;
                    if (written > entry.Length) throw new InvalidDataException("Unexpected unpacked size.");
                    writer.Write(buffer, 0, count);
                }
                if (written != entry.Length) throw new InvalidDataException("Truncated update entry.");
            }
            var package = EnginePackage.Read(staging);
            if (!Sha(package.Commit)) throw new InvalidDataException("Invalid update build stamp.");
            using var mutex = SelectionLock();
            Lock(mutex);
            try
            {
                if (expectedSelected is not null && (bundled is null || Select(bundled).Commit != expectedSelected))
                    throw new IOException("Another update changed the selected build. Nothing was switched.");
            if (expectedApproval is not null) VerifyApproval(StudioBandwidth.ApprovalPath, expectedApproval);
            var installed = Version(package.Commit);
            if (Directory.Exists(installed))
                throw new IOException("That build is already stored. Use the bundled build or stage a newer revision.");
            Directory.Move(staging, installed);
            var pointer = Path.Combine(Root, "selected-" + Guid.NewGuid().ToString("N") + ".tmp");
            try
            {
                File.WriteAllText(pointer, package.Commit);
                File.Move(pointer, Active, overwrite: true);
            }
            finally { File.Delete(pointer); }
            return package.Commit;
            }
            finally { mutex.ReleaseMutex(); }
        }
        finally
        {
            if (Directory.Exists(staging)) Directory.Delete(staging, recursive: true);
        }
    }
}
