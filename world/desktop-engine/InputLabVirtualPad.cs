using System.Diagnostics;
using System.Drawing;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.IO.Pipes;
using System.Text.Json;
using System.Windows.Automation;

namespace Tgg.Engine.Studio;

// One visible local controller/target rehearsal in the existing Input Lab.
// Pairing is local and in-memory only. No network, HWND discovery, global
// keyboard/mouse injection, clipboard, desktop pixels, or user-file access.
internal sealed class InputLabVirtualPad : Form
{
    private const string LabTitle = "TGG Input Lab - local virtual keyboard and pointer";
    private const string Expected = "TGG 12";
    private const int Limit = 12;
    private static readonly Color Off = Color.FromArgb(48, 65, 86);
    private static readonly Color On = Color.FromArgb(30, 165, 92);
    private static readonly Rectangle TargetRect = new(210, 70, 80, 40);
    private readonly Button create = Btn("TggPadPairCreate", "Create local code", 20, 55, 150);
    private readonly Button createIpc = Btn("TggPadIpcCreate", "Create local Connect ticket", 355, 55, 195);
    private readonly Label codeDisplay = new() { Left = 180, Top = 57, Width = 170, Height = 40, Text = "No selected local controller." };
    private readonly TextBox pairValue = new() { Name = "TggPadPairValue", AccessibleName = "Local pairing code", Left = 20, Top = 104, Width = 135, MaxLength = 6, Enabled = false };
    private readonly Button pair = Btn("TggPadPair", "Pair view-only", 165, 100, 140, false);
    private readonly Button allow = Btn("TggPadAllow", "Allow (30 seconds)", 20, 141, 160, false);
    private readonly Button takeBack = Btn("TggPadTakeBack", "Take Back", 190, 141, 120, false);
    private readonly Label state = new() { Left = 20, Top = 182, Width = 530, Height = 57, Text = "VIEW ONLY. Pairing grants no input." };
    private readonly TextBox targetValue = new() { Name = "TggPadTargetValue", AccessibleName = "Synthetic target value", Left = 20, Top = 245, Width = 530, ReadOnly = true };
    private readonly Panel frame = new() { Name = "TggPadOwnFrame", Left = 20, Top = 328, Width = 300, Height = 180 };
    private readonly Button t = Btn("TggPadKeyT", "T", 20, 280, 65, false);
    private readonly Button g = Btn("TggPadKeyG", "G", 90, 280, 65, false);
    private readonly Button space = Btn("TggPadKeySpace", "Space", 160, 280, 85, false);
    private readonly Button one = Btn("TggPadKey1", "1", 250, 280, 65, false);
    private readonly Button two = Btn("TggPadKey2", "2", 320, 280, 65, false);
    private readonly Button back = Btn("TggPadBackspace", "Backspace", 390, 280, 160, false);
    private readonly Button up = Btn("TggPadUp", "↑ Up", 390, 335, 90, false);
    private readonly Button left = Btn("TggPadLeft", "← Left", 330, 375, 105, false);
    private readonly Button right = Btn("TggPadRight", "Right →", 440, 375, 110, false);
    private readonly Button down = Btn("TggPadDown", "↓ Down", 390, 415, 90, false);
    private readonly Button click = Btn("TggPadClick", "Click target", 330, 460, 220, false);
    private readonly ListBox audit = new() { Name = "TggPadAudit", AccessibleName = "Local synthetic action audit", Left = 20, Top = 528, Width = 530, Height = 88, TabStop = false };
    private readonly Label footer = new() { Left = 20, Top = 623, Width = 530, Height = 65, Text = "Type TGG 12 with the local pad. Move the drawn pointer to the highlighted square and click. This never moves the system cursor, sends OS keys or controls another app." };
    private readonly System.Windows.Forms.Timer safety = new() { Interval = 50 };
    private readonly bool verification, ipcVerification;
    private LabIpcPipe? ipc;
    private LabIpcRequest? ipcRequest;
    private long ipcAllowedUtc;
    private string? code;
    private long codeStart, pairStart, grantStart;
    private bool paired, granted, completed;
    private int actions, x, y, result = 4;
    private string revocation = "";
    private Button[] ActButtons => [t,g,space,one,two,back,up,left,right,down,click];

    [DllImport("user32.dll")] private static extern IntPtr GetForegroundWindow();
    private bool OwnFocused => !IsDisposed && Visible && !Disposing && WindowState != FormWindowState.Minimized
        && ContainsFocus && GetForegroundWindow() == Handle;
    private static bool Within(long start, int seconds) => Stopwatch.GetElapsedTime(start) < TimeSpan.FromSeconds(seconds);
    private bool Permit => granted && OwnFocused && Within(grantStart,30) && actions < Limit && (ipcRequest is null || ipc is { Alive:true } && ipcRequest.Current(LabIpcTicket.Now));

    private static Button Btn(string id,string label,int x,int y,int width,bool enabled=true) =>
        new() { Name=id, AccessibleName=label, Text=label, Left=x, Top=y, Width=width, Height=30, Enabled=enabled };

    private InputLabVirtualPad(bool verify,bool verifyIpc=false)
    {
        verification = verify; ipcVerification=verifyIpc;
        Text = AccessibleName = LabTitle;
        Name = "TggInputLabVirtualPad";
        ClientSize = new Size(570, 690);
        AutoScaleMode = AutoScaleMode.None;
        FormBorderStyle = FormBorderStyle.FixedDialog;
        MaximizeBox = false;
        StartPosition = FormStartPosition.CenterParent;
        Controls.AddRange(new Control[]{
            new Label{Left=20,Top=12,Width=530,Height=39,Text="TGG local controller rehearsal. Pair this own-window panel, then grant separately. No remote device or desktop access."},
            create,createIpc,codeDisplay,pairValue,pair,allow,takeBack,state,targetValue,t,g,space,one,two,back,frame,up,left,right,down,click,
            new Label{Left=20,Top=510,Width=530,Height=18,Text="Local session audit · synthetic actions only"},audit,footer
        });
        create.Click += (_,_) => CreatePairing();
        createIpc.Click += (_,_) => CreateIpc();
        pair.Click += (_,_) => PairLocal();
        allow.Click += (_,_) => AllowLocal();
        takeBack.Click += (_,_) => Revoke("Take Back selected.");
        t.Click += (_,_) => Key('T');
        g.Click += (_,_) => Key('G');
        space.Click += (_,_) => Key(' ');
        one.Click += (_,_) => Key('1');
        two.Click += (_,_) => Key('2');
        back.Click += (_,_) => Key('\b');
        up.Click += (_,_) => Move(0,-1);
        down.Click += (_,_) => Move(0,1);
        left.Click += (_,_) => Move(-1,0);
        right.Click += (_,_) => Move(1,0);
        click.Click += (_,_) => ClickTarget();
        frame.Paint += (_,e) => DrawFrame(e.Graphics);
        safety.Tick += (_,_) => {
            if(granted && (!OwnFocused || !Within(grantStart,30) || ipcRequest is not null && (ipc is not {Alive:true} || !ipcRequest.Current(LabIpcTicket.Now)))) Revoke(!OwnFocused?"Focus lost.":!Within(grantStart,30)?"Permission expired.":"Connection lost or ticket expired.");
            else if(!granted && paired && ipcRequest is null && (!OwnFocused || !Within(pairStart,60))) Revoke("Pairing expired or lost focus.");
            else if(code is not null && (!OwnFocused || !Within(codeStart,60))) Revoke("Local code expired or lost focus.");
            else if(ipc is not null && !ipc.Ticket.Current(LabIpcTicket.Now)) Revoke("Connect ticket expired.");
        };
        Deactivate += (_,_) => { if(code is not null || paired && ipcRequest is null || granted) Revoke("Window no longer focused."); };
        FormClosing += (_,_) => Revoke("Window closing.");
        FormClosed += (_,_) => safety.Dispose();
        Shown += async (_,_) => { safety.Start(); if(ipcVerification)await VerifyIpc();else if(verification) await Verify(); };
    }

    private void UpdateButtons()
    {
        create.Enabled = createIpc.Enabled = !paired && !granted && ipc is null;
        pair.Enabled = code is not null && !paired && !granted;
        pairValue.Enabled=pair.Enabled||ipc is not null && ipcRequest is null;
        allow.Enabled = paired && !granted;
        takeBack.Enabled = code is not null || paired || granted || ipc is not null;
        foreach(var b in ActButtons) b.Enabled = Permit && ipcRequest is null;
    }
    private void RecordAudit(string message)
    {
        audit.Items.Add(message);
        while(audit.Items.Count>24)audit.Items.RemoveAt(0);
        if(audit.Items.Count>0)audit.TopIndex=audit.Items.Count-1;
    }
    private void Revoke(string why)
    {
        var ending=ipc;ipc=null;ipcRequest=null;ending?.Dispose();
        code = null; paired = granted = false;
        pairValue.ReadOnly=false;pairValue.MaxLength=6;pairValue.Width=135;pair.Visible=true;pairValue.Clear();
        codeDisplay.Text = "No selected local controller.";
        revocation = why; state.Text = why + " VIEW ONLY. Pair and Allow again.";
        RecordAudit(why);
        UpdateButtons();
    }
    private void CreatePairing()
    {
        if(paired || granted || ipc is not null || !OwnFocused) return;
        code = RandomNumberGenerator.GetInt32(100000,1000000).ToString();
        codeStart = Stopwatch.GetTimestamp();
        codeDisplay.Text = "Visible local code: "+code+" (60 seconds)";
        pairValue.Clear();
        state.Text = "Select this local controller with the shown code. Still view-only.";
        RecordAudit("Local code created; view-only.");
        UpdateButtons();
        pairValue.Focus();
    }
    private void PairLocal()
    {
        if(!OwnFocused || code is null || !Within(codeStart,60) || pairValue.Text != code)
        {
            Revoke("Local pairing refused."); return;
        }
        code = null; paired = true; pairStart=Stopwatch.GetTimestamp();
        pairValue.Clear(); codeDisplay.Text = "Local same-window controller paired.";
        state.Text = "PAIRED VIEW ONLY. Only the separate Allow can enable the pad.";
        RecordAudit("Local pair selected; view-only.");
        UpdateButtons();
    }
    private void AllowLocal()
    {
        if(!paired || granted || !OwnFocused || !Within(pairStart,60) || ipcRequest is not null && (ipc is not {Alive:true} || !ipcRequest.Current(LabIpcTicket.Now))) return;
        granted=true; completed=false; actions=0; x=y=0;
        grantStart=Stopwatch.GetTimestamp(); targetValue.Clear(); revocation="";
        state.Text = "ALLOWED this local pad only · 30 seconds · 12 actions maximum.";
        RecordAudit("Explicit owner Allow; 30 seconds, 12 actions.");
        frame.Invalidate(); UpdateButtons();
        if(ipcRequest is not null){ipcAllowedUtc=LabIpcTicket.Now;_ = RunIpcSample();}
    }
    private bool BeginAction()
    {
        if(!Permit) return false;
        actions++; return true;
    }
    private void EndAction()
    {
        if(actions>=Limit) Revoke("Action budget exhausted.");
        else UpdateButtons();
    }
    private void Key(char c)
    {
        if(!BeginAction())return;
        string before=targetValue.Text;
        if(c=='\b'){if(before.Length>0)targetValue.Text=before[..^1];}
        else if(before.Length<Expected.Length)targetValue.Text=before+c;
        RecordAudit("Virtual key accepted; synthetic target only.");
        EndAction();
    }
    private void Move(int dx,int dy)
    {
        if(!BeginAction())return;
        x=Math.Clamp(x+dx,0,2); y=Math.Clamp(y+dy,0,2); frame.Invalidate(); RecordAudit("Own drawn pointer moved within grid."); EndAction();
    }
    private void ClickTarget()
    {
        if(!BeginAction())return;
        RecordAudit("Own target click attempted.");
        if(x==2 && y==1 && targetValue.Text==Expected)
        {
            frame.Refresh();
            Color before=ReadPixel();
            completed=true; frame.Refresh();
            bool proof=before.ToArgb()==Off.ToArgb() && ReadPixel().ToArgb()==On.ToArgb();
            if(ipcRequest is not null){
                string? receipt=proof?ipcRequest.Receipt(ipcAllowedUtc,LabIpcTicket.Now,actions):null;
                if(receipt is not null && ipc is {Alive:true} live){ipc=null;live.Complete(receipt);}
                else proof=false;
            }
            Revoke(proof?"PASS: virtual keys, drawn pointer, target click and own rendered pixel confirmed.":"HOLD: target render not confirmed.");
            if(!proof) completed=false;
        }
        else {state.Text="Target not yet ready. Match the synthetic text and move to the highlighted square.";EndAction();}
    }
    private void CreateIpc()
    {
        if(!OwnFocused||paired||granted||ipc is not null)return;
        // One explicit locally-created offer. View-only while owner moves to
        // existing Connect console; the native Allow remains focus-bound.
        LabIpcPipe bridge;
        try{bridge=new LabIpcPipe();}catch{Revoke("Local IPC unavailable.");return;}
        ipc=bridge;code=null;pair.Visible=false;
        pairValue.Width=530;pairValue.MaxLength=1024;pairValue.ReadOnly=true;pairValue.Text=bridge.Ticket.ToJson();
        codeDisplay.Text="Local ticket · 60s.";
        state.Text="View-only ticket. Copy this one-use offer into the existing local Connect owner pairing form. Return here for Allow.";
        RecordAudit("Local same-user IPC offer created; no control.");UpdateButtons();
        _=bridge.RunAsync(request=>{
            try{return (bool)Invoke(new Func<bool>(()=>AcceptIpc(bridge,request)));}catch{return false;}
        },()=>{
            try{BeginInvoke(new Action(()=>{if(ReferenceEquals(ipc,bridge))Revoke("Local Connect disconnected.");}));}catch{}
        });
    }
    private bool AcceptIpc(LabIpcPipe bridge,LabIpcRequest request)
    {
        if(!ReferenceEquals(ipc,bridge)||paired||granted||!bridge.Alive||!request.Current(LabIpcTicket.Now))return false;
        ipcRequest=request;paired=true;pairStart=Stopwatch.GetTimestamp();pairValue.Clear();
        codeDisplay.Text="Paired view-only.";
        state.Text="Requested by "+request.Adapter+" · fixed own-window sample. Only the visible Allow enables it.";
        RecordAudit("Local paired requester metadata received; Connect checks credential; view-only.");UpdateButtons();
        return true;
    }
    private async Task RunIpcSample()
    {
        var bridge=ipc;
        Action[] sequence=[()=>Key('T'),()=>Key('G'),()=>Key('G'),()=>Key(' '),()=>Key('1'),()=>Key('2'),()=>Move(1,0),()=>Move(1,0),()=>Move(0,1),ClickTarget];
        foreach(var action in sequence){
            await Task.Delay(80);
            if(!Permit||!ReferenceEquals(ipc,bridge)){if(ReferenceEquals(ipc,bridge))Revoke("IPC action held.");return;}
            action();
        }
    }
    private void DrawFrame(Graphics graphics)
    {
        graphics.Clear(Color.FromArgb(23,32,45));
        using var lines=new Pen(Color.FromArgb(130,145,161));
        for(int i=1;i<3;i++){graphics.DrawLine(lines,i*100,0,i*100,180);graphics.DrawLine(lines,0,i*60,300,i*60);}
        using var target=new SolidBrush(completed?On:Off);
        graphics.FillRectangle(target,TargetRect);
        using var pointer=new SolidBrush(Color.FromArgb(255,218,107));
        graphics.FillEllipse(pointer,x*100+45,y*60+25,10,10);
    }
    private Color ReadPixel()
    {
        using var image = new Bitmap(frame.Width,frame.Height);
        frame.DrawToBitmap(image,new Rectangle(Point.Empty,image.Size));
        return image.GetPixel(220,80);
    }
    private AutomationElement OwnElement(IntPtr handle,string id)
    {
        var node=AutomationElement.FromHandle(handle);
        if(node.Current.ProcessId!=Environment.ProcessId || node.Current.NativeWindowHandle!=unchecked((int)handle.ToInt64()) || node.Current.AutomationId!=id)
            throw new InvalidOperationException("Unexpected own control.");
        return node;
    }
    private void VerifyRoot(IntPtr hwnd)
    {
        var root=AutomationElement.FromHandle(hwnd);
        if(root.Current.ProcessId!=Environment.ProcessId || root.Current.NativeWindowHandle!=unchecked((int)hwnd.ToInt64()) || root.Current.Name!=LabTitle)
            throw new InvalidOperationException("Unexpected own window.");
    }
    private async Task FixtureButton(Button button)
    {
        IntPtr root=Handle, hwnd=button.Handle; string id=button.Name;
        await Task.Run(()=>{VerifyRoot(root);var node=OwnElement(hwnd,id); if(!node.Current.IsEnabled)throw new InvalidOperationException("Disabled fixture action.");
            ((InvokePattern)node.GetCurrentPattern(InvokePattern.Pattern)).Invoke();});
        await Task.Delay(100);
    }
    private async Task FixtureCode(string text)
    {
        IntPtr root=Handle,hwnd=pairValue.Handle;
        await Task.Run(()=>{VerifyRoot(root); var node=OwnElement(hwnd,"TggPadPairValue");
            var setter=(ValuePattern)node.GetCurrentPattern(ValuePattern.Pattern);
            setter.SetValue(text); if(setter.Current.Value!=text)throw new InvalidOperationException();});
    }
    private async Task PairFixture()
    {
        await FixtureButton(create); if(code is null)throw new InvalidOperationException();
        await FixtureCode(code); await FixtureButton(pair);
        if(!paired || granted || ActButtons.Any(b=>b.Enabled))throw new InvalidOperationException("Pairing is not a control grant.");
    }
    private async Task Verify()
    {
        using var watchdog=new System.Windows.Forms.Timer{Interval=60_000};
        watchdog.Tick+=(_,_)=>{result=5;Close();};watchdog.Start();
        try{
            await Task.Delay(400);
            if(!OwnFocused){result=3;return;}
            if(ActButtons.Any(b=>b.Enabled) || Permit)return;
            await FixtureButton(create); await FixtureCode("000000"); await FixtureButton(pair);
            if(paired || granted || allow.Enabled)return;
            await PairFixture(); await FixtureButton(allow);
            if(!Permit)return;
            Color before=ReadPixel();
            foreach(var b in new[]{t,g,g,space,one,two,right,right,down,click})await FixtureButton(b);
            if(!completed || granted || paired || targetValue.Text!=Expected || before.ToArgb()!=Off.ToArgb() || ReadPixel().ToArgb()!=On.ToArgb()
                || !revocation.StartsWith("PASS:") || ActButtons.Any(b=>b.Enabled) || audit.Items.Count<10)return;
            await PairFixture();await FixtureButton(allow);await FixtureButton(t);await FixtureButton(takeBack);
            if(granted || paired || Permit || ActButtons.Any(b=>b.Enabled) || revocation!="Take Back selected.")return;
            await PairFixture();await FixtureButton(allow);await Task.Delay(30_250);
            if(granted || paired || Permit || ActButtons.Any(b=>b.Enabled) || revocation!="Permission expired.")return;
            result=0;
        }catch(Exception){result=4;}
        finally{Close();}
    }
    // Hosted own-window proof: the synthetic same-user client uses the
    // actual IPC pipe; only native test operator clicks Allow through UIA.
    private async Task<string?> FixturePeer(LabIpcTicket ticket,string capability,string adapter="tgg-astro")
    {
        using var peer=new NamedPipeClientStream(".",ticket.PipeName,PipeDirection.InOut,PipeOptions.Asynchronous|PipeOptions.CurrentUserOnly);
        using var timeout=new CancellationTokenSource(15_000);
        await peer.ConnectAsync(timeout.Token);
        var issued=LabIpcTicket.Now;
        var request=JsonSerializer.Serialize(new{schema=LabIpcRequest.Schema,session=ticket.Session,capability,request_id=Guid.NewGuid().ToString("N"),
            requester_adapter_id=adapter,credential_id="11111111-1111-4111-8111-111111111111",action=LabIpcTicket.Action,issued_ms=issued,expires_ms=ticket.Expires});
        await LabIpcPipe.SendFrame(peer,request,timeout.Token);
        try{return await LabIpcPipe.ReadFrame(peer,timeout.Token);}catch(IOException){return null;}
    }
    private async Task VerifyIpc()
    {
        using var watchdog=new System.Windows.Forms.Timer{Interval=40_000};
        watchdog.Tick+=(_,_)=>{result=5;Close();};watchdog.Start();
        try{
            await Task.Delay(400);if(!OwnFocused){result=3;return;}
            await FixtureButton(createIpc);if(ipc is null)return;
            var bad=await FixturePeer(ipc.Ticket,new string('0',64));
            await Task.Delay(150);if(bad is not null||paired||granted||ipc is not null)return;
            await FixtureButton(createIpc);if(ipc is null)return;
            var ticket=ipc.Ticket;var pending=FixturePeer(ticket,ticket.Capability);
            for(int i=0;i<40&&!paired;i++)await Task.Delay(50);
            if(!paired||granted||ActButtons.Any(b=>b.Enabled)||pending.IsCompleted)return;
            await FixtureButton(takeBack);
            if(await pending is not null||paired||granted)return;
            await FixtureButton(createIpc);if(ipc is null)return;
            ticket=ipc.Ticket;pending=FixturePeer(ticket,ticket.Capability,"tgg-codex");
            for(int i=0;i<40&&!paired;i++)await Task.Delay(50);
            if(!paired||granted||pending.IsCompleted)return;
            await FixtureButton(allow);
            var raw=await pending;
            if(raw is null||!completed||granted||paired||targetValue.Text!=Expected||ReadPixel().ToArgb()!=On.ToArgb())return;
            using var doc=JsonDocument.Parse(raw);var r=doc.RootElement;
            if(r.GetProperty("schema").GetString()!=LabIpcRequest.ReceiptSchema||r.GetProperty("session").GetString()!=ticket.Session||
                r.GetProperty("requester_adapter_id").GetString()!="tgg-codex"||r.GetProperty("actions").GetInt32()!=10||!r.GetProperty("render_pixel_changed").GetBoolean())return;
            result=0;
        }catch(Exception){result=4;}finally{Close();}
    }
#if TGG_BROKER_FIXTURE
    // Test-build-only, never part of installed review or production. The caller
    // receives an ephemeral synthetic ticket over redirected stdout; no files,
    // credentials or actual owner grants. The same own-window focus/expiry gate
    // applies to the fixture's own typed UIA Allow, with no global input.
    private async Task VerifyBroker()
    {
        using var watchdog=new System.Windows.Forms.Timer{Interval=40_000};
        watchdog.Tick+=(_,_)=>{result=5;Close();};watchdog.Start();
        try{
            await Task.Delay(400);if(!OwnFocused || !Console.IsOutputRedirected){result=3;return;}
            await FixtureButton(createIpc);if(ipc is null)return;
            var ticket=ipc.Ticket;
            Console.WriteLine(ticket.ToJson());Console.Out.Flush();
            for(int i=0;i<250&&!paired;i++)await Task.Delay(100);
            if(!paired||granted||ActButtons.Any(b=>b.Enabled)||ipcRequest is null||ipcRequest.Adapter!="tgg-codex"||!OwnFocused)return;
            await FixtureButton(allow);
            for(int i=0;i<100&&!completed;i++)await Task.Delay(50);
            if(!completed||granted||paired||targetValue.Text!=Expected||ReadPixel().ToArgb()!=On.ToArgb()||ActButtons.Any(b=>b.Enabled))return;
            // Wait for the real broker peer's receipt transmission to complete,
            // then keep this safe test result visible briefly before closing.
            await Task.Delay(900);
            result=0;
        }catch(Exception){result=4;}finally{Close();}
    }
    internal static int VerifyBrokerLocal(){
        ApplicationConfiguration.Initialize();using var pad=new InputLabVirtualPad(false);
        pad.Shown+=async (_,_)=>await pad.VerifyBroker();Application.Run(pad);return pad.result;
    }
#endif
    internal static int VerifyIpcLocal(){ApplicationConfiguration.Initialize();using var pad=new InputLabVirtualPad(false,true);Application.Run(pad);return pad.result;}
    internal static void ShowLocal(IWin32Window parent){using var pad=new InputLabVirtualPad(false);pad.ShowDialog(parent);}
    internal static int VerifyLocal(){ApplicationConfiguration.Initialize();using var pad=new InputLabVirtualPad(true);Application.Run(pad);return pad.result;}
}
