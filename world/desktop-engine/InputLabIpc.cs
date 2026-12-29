using System.IO.Pipes;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace Tgg.Engine.Studio;

// Fixed same-Windows-user channel, active only in the visible disposable lab.
// The pipe never accepts general keyboard/mouse data, targets, paths or shell.
internal sealed record LabIpcTicket(string Session,string Capability,long Issued,long Expires)
{
    internal const string Schema="tgg.input-lab.ipc-pair.v1";
    internal const string Action="own-window-virtual-pad-sample";
    internal string PipeName=>"TGG.InputLab.VirtualPad."+Session;
    internal static long Now=>DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
    internal static LabIpcTicket Create()=>new(Guid.NewGuid().ToString("N"),Convert.ToHexString(RandomNumberGenerator.GetBytes(32)).ToLowerInvariant(),Now,Now+59_000);
    internal bool Current(long now)=>Issued<=now&&now<Expires&&Expires-Issued<=60_000;
    internal string ToJson()=>JsonSerializer.Serialize(new{schema=Schema,session=Session,capability=Capability,issued_ms=Issued,expires_ms=Expires});
}
internal sealed record LabIpcRequest(string Session,string Id,string Adapter,string Credential,long Issued,long Expires)
{
    internal const string Schema="tgg.input-lab.ipc-request.v1";
    internal const string ReceiptSchema="tgg.input-lab.ipc-receipt.v1";
    internal bool Current(long now)=>Issued<=now&&now<Expires&&Expires-Issued<=60_000;
    internal static bool Exact(JsonElement r,string[] fields){if(r.ValueKind!=JsonValueKind.Object)return false;var names=r.EnumerateObject().Select(p=>p.Name).ToArray();return names.Length==fields.Length&&names.ToHashSet(StringComparer.Ordinal).SetEquals(fields);}
    private static string? String(JsonElement r,string key)=>r.TryGetProperty(key,out var v)&&v.ValueKind==JsonValueKind.String?v.GetString():null;
    private static bool Time(JsonElement r,string key,out long value){value=0;return r.TryGetProperty(key,out var v)&&v.ValueKind==JsonValueKind.Number&&v.TryGetInt64(out value)&&value is >=0 and <=9_007_199_254_740_991;}
    internal static LabIpcRequest? Parse(string raw,LabIpcTicket t,long now)
    {
        if(raw.Length>1900||raw.Contains('\\')||!t.Current(now))return null;
        try{
            using var doc=JsonDocument.Parse(raw);var r=doc.RootElement;
            if(!Exact(r,["schema","session","capability","request_id","requester_adapter_id","credential_id","action","issued_ms","expires_ms"])||
                String(r,"schema")!=Schema||String(r,"session")!=t.Session||String(r,"action")!=LabIpcTicket.Action||
                String(r,"capability") is not string key||key.Length!=64||
                !CryptographicOperations.FixedTimeEquals(Encoding.ASCII.GetBytes(key),Encoding.ASCII.GetBytes(t.Capability))||
                String(r,"request_id") is not string id||!Regex.IsMatch(id,"^[a-f0-9]{32}$")||
                String(r,"requester_adapter_id") is not string adapter||adapter is not ("tgg-astro" or "tgg-skydrive" or "tgg-codex")||
                String(r,"credential_id") is not string cred||!Regex.IsMatch(cred,"^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$")||
                !Time(r,"issued_ms",out long issued)||!Time(r,"expires_ms",out long expires)||issued<t.Issued||expires>t.Expires)return null;
            var request=new LabIpcRequest(t.Session,id,adapter,cred,issued,expires);
            return request.Current(now)?request:null;
        }catch(JsonException){return null;}
    }
    internal string? Receipt(long allow,long completed,int actions)
    {
        if(!Current(allow)||completed<allow||completed>=Expires||completed-allow>=30_000||actions!=10)return null;
        return JsonSerializer.Serialize(new{schema=ReceiptSchema,session=Session,request_id=Id,requester_adapter_id=Adapter,credential_id=Credential,
          action=LabIpcTicket.Action,issued_ms=Issued,expires_ms=Expires,allowed_ms=allow,completed_ms=completed,state="passed",actions,
          value_match=true,pointer_target=true,render_pixel_changed=true});
    }
}
internal sealed class LabIpcPipe : IDisposable
{
    internal LabIpcTicket Ticket {get;}=LabIpcTicket.Create();
    private readonly NamedPipeServerStream server;
    private readonly CancellationTokenSource lifetime=new();
    private readonly TaskCompletionSource<string> result=new(TaskCreationOptions.RunContinuationsAsynchronously);
    private int peerAlive;
    internal bool Alive=>Volatile.Read(ref peerAlive)==1&&!lifetime.IsCancellationRequested;
    internal LabIpcPipe()
    {
        if(!OperatingSystem.IsWindows())throw new PlatformNotSupportedException();
        server=new NamedPipeServerStream(Ticket.PipeName,PipeDirection.InOut,1,PipeTransmissionMode.Byte,PipeOptions.Asynchronous|PipeOptions.CurrentUserOnly,4096,4096);
        lifetime.CancelAfter(TimeSpan.FromSeconds(60));
    }
    internal static async Task<string?> ReadFrame(Stream pipe,CancellationToken cancellation)
    {
        var bytes=new List<byte>(256);var one=new byte[1];
        while(bytes.Count<1900){
            if(await pipe.ReadAsync(one.AsMemory(),cancellation)==0)return null;
            if(one[0]==10)return Encoding.UTF8.GetString(bytes.ToArray());
            if(one[0]<32||one[0]>126)return null;
            bytes.Add(one[0]);
        }
        return null;
    }
    internal static Task SendFrame(Stream pipe,string payload,CancellationToken cancellation)=>
        pipe.WriteAsync(Encoding.UTF8.GetBytes(payload+"\n").AsMemory(),cancellation).AsTask();
    internal async Task RunAsync(Func<LabIpcRequest,bool> onRequest,Action onClosed)
    {
        try{
            await server.WaitForConnectionAsync(lifetime.Token);
            var raw=await ReadFrame(server,lifetime.Token);
            var request=raw is null?null:LabIpcRequest.Parse(raw,Ticket,LabIpcTicket.Now);
            if(request is null)return;
            Interlocked.Exchange(ref peerAlive,1);
            using var monitorCts=CancellationTokenSource.CreateLinkedTokenSource(lifetime.Token);
            var monitor=server.ReadAsync(new byte[1].AsMemory(),monitorCts.Token).AsTask();
            if(!onRequest(request))return;
            var finished=await Task.WhenAny(result.Task,monitor);
            if(finished!=result.Task||monitor.IsCompleted||lifetime.IsCancellationRequested)return;
            monitorCts.Cancel();
            try{await monitor;}catch(OperationCanceledException){}
            if(!request.Current(LabIpcTicket.Now)||!Alive)return;
            await SendFrame(server,await result.Task,lifetime.Token);
            await server.FlushAsync(lifetime.Token);
        }catch(Exception e) when(e is IOException or OperationCanceledException or ObjectDisposedException or InvalidOperationException){}
        finally{Interlocked.Exchange(ref peerAlive,0);server.Dispose();lifetime.Dispose();onClosed();}
    }
    internal void Complete(string receipt){if(Alive)result.TrySetResult(receipt);}
    public void Dispose(){Interlocked.Exchange(ref peerAlive,0);try{lifetime.Cancel();}catch(ObjectDisposedException){}server.Dispose();}
}
