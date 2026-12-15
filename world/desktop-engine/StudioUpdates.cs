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

    private static FileStream UpdateLock()
    {
        Directory.CreateDirectory(Root);
        return new FileStream(Path.Combine(Root, "stage.lock"), FileMode.OpenOrCreate, FileAccess.Write, FileShare.None);
    }

    internal static string? SelectionStamp()
    {
        try { return File.ReadAllText(Active).Trim(); }
        catch (FileNotFoundException) { return null; }
        catch (DirectoryNotFoundException) { return null; }
    }

    internal static void Rollback()
    {
        using var updateLock = UpdateLock();
        File.Delete(Active);
    }

    internal static string Stage(string archivePath, string digest)
    {
        using var updateLock = UpdateLock();
        return StageCore(archivePath, digest);
    }

    internal static string? StageApproved(string archivePath, string digest, string? expectedSelection)
    {
        using var updateLock = UpdateLock();
        if (SelectionStamp() != expectedSelection) return null;
        return StageCore(archivePath, digest);
    }

    private static string StageCore(string archivePath, string digest)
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
        finally
        {
            if (Directory.Exists(staging)) Directory.Delete(staging, recursive: true);
        }
    }
}
