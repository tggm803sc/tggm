using System.Diagnostics;
using System.Drawing;
using System.Runtime.InteropServices;
using System.Windows.Automation;

namespace Tgg.Engine.Studio;

// Native Windows semantic UIA proof for only THIS disposable fixture.
// There is no transport, desktop enumeration, screen capture, or SendInput.
internal sealed class InputLab : Form
{
    private const string LabTitle = "TGG Input Lab - disposable native test window";
    private const string Sample = "TGG LOCAL INPUT PROOF";
    private const string ValueId = "TggLabValue";
    private const string ClickId = "TggLabClick";
    private const string AllowId = "TggLabAllow";
    private const string TakeBackId = "TggLabTakeBack";
    private static readonly Color Unclicked = Color.FromArgb(42, 55, 75);
    private static readonly Color Clicked = Color.FromArgb(30, 165, 92);
    private readonly TextBox value = new() { Name = ValueId, AccessibleName = "Disposable test value", Left = 20, Top = 104, Width = 420, ReadOnly = true };
    private readonly Button click = new() { Name = ClickId, AccessibleName = "Confirm disposable value", Text = "Confirm value", Left = 20, Top = 138, Width = 140, Enabled = false };
    private readonly Button allow = new() { Name = AllowId, AccessibleName = "Allow fixture control", Text = "Allow (30 seconds)", Left = 20, Top = 52, Width = 155 };
    private readonly Button takeBack = new() { Name = TakeBackId, AccessibleName = "Take Back", Text = "Take Back", Left = 181, Top = 52, Width = 120, Enabled = false };
    private readonly Button run = new() { Name = "TggLabSample", Text = "Run fixed sample", Left = 307, Top = 52, Width = 133, Enabled = false };
    private readonly Panel frame = new() { Name = "TggLabFrame", Left = 20, Top = 182, Width = 420, Height = 88, BackColor = Unclicked };
    private readonly Label status = new() { Left = 20, Top = 286, Width = 420, Height = 80, Text = "VIEW ONLY. Allow authorizes this fixture only." };
    private readonly System.Windows.Forms.Timer safety = new() { Interval = 50 };
    private readonly bool fixtureVerification;
    private long grantStart;
    private int generation;
    private bool granted, running, used;
    private int acceptedClicks;
    private int result = 4;
    private string lastRevocation = "";

    // Read one OS handle and compare to our own; never inspect any other window.
    [DllImport("user32.dll")]
    private static extern IntPtr GetForegroundWindow();

    private bool OwnFocused => !IsDisposed && Visible && !Disposing && WindowState != FormWindowState.Minimized
        && ContainsFocus && GetForegroundWindow() == Handle;

    private bool Permit(int ticket) => granted && ticket == generation && OwnFocused
        && Stopwatch.GetElapsedTime(grantStart) < TimeSpan.FromSeconds(30);

    private void Revoke(string why)
    {
        lastRevocation = why;
        granted = false;
        generation++;
        value.ReadOnly = true;
        click.Enabled = false;
        run.Enabled = false;
        takeBack.Enabled = false;
        allow.Enabled = !running;
        status.Text = why + " VIEW ONLY. A new Allow is required.";
    }

    private void Grant()
    {
        if (granted || running || !OwnFocused) return;
        lastRevocation = "";
        grantStart = Stopwatch.GetTimestamp();
        granted = true;
        generation++;
        used = false;
        acceptedClicks = 0;
        value.Clear();
        value.ReadOnly = false;
        frame.BackColor = Unclicked;
        allow.Enabled = false;
        takeBack.Enabled = true;
        run.Enabled = true;
        click.Enabled = true;
        value.Focus();
        status.Text = "ALLOWED: this disposable window, 30 seconds maximum. Take Back any time.";
    }

    internal InputLab(bool verify)
    {
        fixtureVerification = verify;
        Text = AccessibleName = LabTitle;
        Name = "TggNativeInputLab";
        ClientSize = new Size(460, 385);
        AutoScaleMode = AutoScaleMode.None;
        FormBorderStyle = FormBorderStyle.FixedDialog;
        MaximizeBox = false;
        StartPosition = FormStartPosition.CenterScreen;
        Controls.AddRange(new Control[] {
            new Label { Left = 20, Top = 12, Width = 420, Height = 38,
                Text = "One disposable TGG window. Fixed sample only; no game, desktop, or real files." },
            allow, takeBack, run, value, click, frame, status });
        allow.Click += (_, _) => Grant();
        takeBack.Click += (_, _) => Revoke("Take Back selected.");
        run.Click += async (_, _) => { await RunSample(); };
        click.Click += (_, _) =>
        {
            if (!Permit(generation) || !running || value.Text != Sample) return;
            acceptedClicks++;
            frame.BackColor = Clicked;
            frame.Invalidate();
        };
        safety.Tick += (_, _) =>
        {
            if (!granted) return;
            if (Stopwatch.GetElapsedTime(grantStart) >= TimeSpan.FromSeconds(30)) Revoke("Permission expired.");
            else if (!OwnFocused) Revoke("Focus lost.");
        };
        Deactivate += (_, _) => { if (granted) Revoke("Window no longer focused."); };
        FormClosing += (_, _) => Revoke("Window closing.");
        FormClosed += (_, _) => safety.Dispose();
        Shown += async (_, _) =>
        {
            safety.Start();
            if (fixtureVerification) await VerifyFixture();
        };
    }

    private Color ReadOwnFramePixel()
    {
        // Render this form only into a memory bitmap. No desktop pixels,
        // screenshot files, monitor capture, or retained image.
        using var image = new Bitmap(frame.Width, frame.Height);
        frame.DrawToBitmap(image, new Rectangle(Point.Empty, image.Size));
        return image.GetPixel(10, 10);
    }

    private bool CheckOnUi(int ticket) => (bool)Invoke(new Func<bool>(() => Permit(ticket)));

    private AutomationElement OwnElement(IntPtr hwnd, string automationId)
    {
        var element = AutomationElement.FromHandle(hwnd);
        if (element.Current.ProcessId != Environment.ProcessId ||
            element.Current.NativeWindowHandle != unchecked((int)hwnd.ToInt64()) ||
            element.Current.AutomationId != automationId)
            throw new InvalidOperationException("Unexpected own-window control identity.");
        return element;
    }

    private void VerifyRoot(IntPtr hwnd)
    {
        var root = AutomationElement.FromHandle(hwnd);
        if (root.Current.ProcessId != Environment.ProcessId ||
            root.Current.NativeWindowHandle != unchecked((int)hwnd.ToInt64()) ||
            root.Current.Name != LabTitle)
            throw new InvalidOperationException("Unexpected own-window identity.");
    }

    private async Task<bool> RunSample()
    {
        if (!Permit(generation) || used || running) return false;
        int ticket = generation;
        used = running = true;
        run.Enabled = false;
        value.Focus();
        IntPtr root = Handle, valueHandle = value.Handle, clickHandle = click.Handle;
        bool proof = false;
        try
        {
            Color before = ReadOwnFramePixel();
            await Task.Run(() =>
            {
                VerifyRoot(root);
                if (!CheckOnUi(ticket)) throw new InvalidOperationException("Grant lost.");
                // Structural UI Automation value setting, not physical keystrokes.
                var editor = OwnElement(valueHandle, ValueId);
                if (!editor.Current.HasKeyboardFocus ||
                    !editor.TryGetCurrentPattern(ValuePattern.Pattern, out object editPattern))
                    throw new InvalidOperationException("Own text field not ready.");
                var setter = (ValuePattern)editPattern;
                setter.SetValue(Sample);
                if (setter.Current.Value != Sample || !CheckOnUi(ticket))
                    throw new InvalidOperationException("Value or permission not confirmed.");
                // Semantic button activation, not mouse movement or an OS click.
                var button = OwnElement(clickHandle, ClickId);
                if (!button.TryGetCurrentPattern(InvokePattern.Pattern, out object actionPattern))
                    throw new InvalidOperationException("Own button not invokable.");
                if (!CheckOnUi(ticket)) throw new InvalidOperationException("Grant lost.");
                ((InvokePattern)actionPattern).Invoke();
            });
            for (int i = 0; i < 30 && acceptedClicks == 0 && Permit(ticket); i++) await Task.Delay(30);
            frame.Refresh();
            proof = Permit(ticket) && value.Text == Sample && acceptedClicks == 1
                && before.ToArgb() == Unclicked.ToArgb() && ReadOwnFramePixel().ToArgb() == Clicked.ToArgb();
            status.Text = proof
                ? "PASS: actual native text value, semantic button action, and changed own-form render pixel."
                : "HOLD: no complete native sample proof.";
            return proof;
        }
        catch (Exception) { status.Text = "HOLD: native UIA fixture failed or lost permission."; return false; }
        finally
        {
            running = false;
            click.Enabled = false;
            value.ReadOnly = true;
            if (!proof) Revoke("Sample did not complete.");
            allow.Enabled = !granted;
        }
    }

    // Hosted test only. A test operator invokes THIS fixture's explicit Allow
    // and Take Back via UIA. Normal mode never grants or runs anything itself.
    private async Task FixtureButton(Button button, string id)
    {
        IntPtr root = Handle, hwnd = button.Handle;
        await Task.Run(() =>
        {
            VerifyRoot(root);
            var node = OwnElement(hwnd, id);
            if (!node.Current.IsEnabled) throw new InvalidOperationException("Fixture button unavailable.");
            ((InvokePattern)node.GetCurrentPattern(InvokePattern.Pattern)).Invoke();
        });
        await Task.Delay(100);
    }

    private async Task VerifyFixture()
    {
        using var watchdog = new System.Windows.Forms.Timer { Interval = 65_000 };
        watchdog.Tick += (_, _) => { result = 5; Close(); };
        watchdog.Start();
        try
        {
            // No forced foreground takeover; a noninteractive runner holds.
            await Task.Delay(400);
            if (!OwnFocused) { result = 3; return; }
            if (await RunSample()) return;
            await FixtureButton(allow, AllowId);
            if (!granted || !await RunSample()) return;
            await FixtureButton(takeBack, TakeBackId);
            if (granted || lastRevocation != "Take Back selected." || !value.ReadOnly || click.Enabled || await RunSample()) return;
            await FixtureButton(allow, AllowId);
            if (!granted) return;
            await Task.Delay(30_250);
            if (granted || lastRevocation != "Permission expired." || !value.ReadOnly || click.Enabled || await RunSample()) return;
            result = 0;
        }
        catch (Exception) { result = 4; }
        finally { Close(); }
    }

    internal static int Open(bool verify)
    {
        ApplicationConfiguration.Initialize();
        using var lab = new InputLab(verify);
        Application.Run(lab);
        return verify ? lab.result : 0;
    }
}
