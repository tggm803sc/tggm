using System.IO.Pipes;

namespace Tgg.Engine.Studio;

// One room action, one local user, one explicit opt-in. Not a desktop remote.
internal static class StudioControlPipe
{
    private const string Name = "TGG.EngineStudio.Walk.v1";
    private const byte Walk = 0x57;
    private const byte Queued = 0x01;

    internal static async Task<bool> ReceiveOnceAsync(Func<Task<bool>> walk, CancellationToken cancel, string? testName = null)
    {
        using var server = new NamedPipeServerStream(testName ?? Name, PipeDirection.InOut, 1, PipeTransmissionMode.Byte,
            PipeOptions.Asynchronous | PipeOptions.CurrentUserOnly);
        await server.WaitForConnectionAsync(cancel);
        byte[] input = new byte[1];
        int received = await server.ReadAsync(input.AsMemory(), cancel);
        bool queued = received == 1 && input[0] == Walk && !cancel.IsCancellationRequested && await walk();
        await server.WriteAsync(new byte[] { queued ? Queued : (byte)0 }, cancel);
        return queued;
    }

    private static async Task<bool> SendAsync(byte input, CancellationToken cancel, string? testName = null)
    {
        using var client = new NamedPipeClientStream(".", testName ?? Name, PipeDirection.InOut,
            PipeOptions.Asynchronous | PipeOptions.CurrentUserOnly);
        await client.ConnectAsync(1500, cancel);
        await client.WriteAsync(new byte[] { input }, cancel);
        byte[] reply = new byte[1];
        return await client.ReadAsync(reply.AsMemory(), cancel) == 1 && reply[0] == Queued;
    }

    internal static int WalkOnce()
    {
        using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(4));
        return SendAsync(Walk, timeout.Token).GetAwaiter().GetResult() ? 0 : 2;
    }

    internal static int Check()
    {
        return CheckAsync().GetAwaiter().GetResult();
    }

    private static async Task<int> CheckAsync()
    {
        using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(8));
        var name = Name + "." + Guid.NewGuid().ToString("N");
        int count = 0;
        var denied = ReceiveOnceAsync(() => Task.FromResult(++count == 1), timeout.Token, name);
        if (await SendAsync(0, timeout.Token, name) || await denied || count != 0) return 2;
        var allowed = ReceiveOnceAsync(() => Task.FromResult(++count == 1), timeout.Token, name);
        if (!await SendAsync(Walk, timeout.Token, name) || !await allowed || count != 1) return 2;
        var gameDeclined = ReceiveOnceAsync(() => Task.FromResult(false), timeout.Token, name);
        if (await SendAsync(Walk, timeout.Token, name) || await gameDeclined) return 2;
        return 0;
    }
}
