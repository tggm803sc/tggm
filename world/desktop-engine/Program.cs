using System.Drawing;
using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace Tgg.Engine.Studio;

internal sealed record EnginePackage(string Root, string Commit)
{
    internal static EnginePackage Read(string root)
    {
        foreach (string path in new[] { "game-studio/index.html", "world.html" })
            if (!File.Exists(Path.Combine(root, path)))
                throw new InvalidDataException("The studio bundle is incomplete. Extract the full portable ZIP.");
        using var stamp = JsonDocument.Parse(File.ReadAllText(Path.Combine(root, "tgg-desktop-build.json")));
        var commit = stamp.RootElement.GetProperty("commit").GetString();
        if (commit is null || !Regex.IsMatch(commit, "^[0-9a-f]{40}$"))
            throw new InvalidDataException("The studio build stamp is missing or invalid.");
        return new EnginePackage(root, commit);
    }
}

internal static class Program
{
    private static int RestoreBundled()
    {
        StudioUpdates.Rollback();
        return 0;
    }

    private static int VerifyBandwidth()
    {
        StudioBandwidthChecks.Run().GetAwaiter().GetResult();
        return 0;
    }

    [STAThread]
    private static int Main(string[] args)
    {
        bool check = args.Length > 0;
        try
        {
            var bundle = EnginePackage.Read(Path.GetFullPath(Path.Combine(AppContext.BaseDirectory, "web")));
            if (check)
            {
                return args switch
                {
                    ["--validate-package"] => 0,
                    ["--verify-bandwidth"] => VerifyBandwidth(),
                    ["--verify-local-qa"] => StudioLocalQa.Run(bundle, false, true, null, default)
                        .GetAwaiter().GetResult().Outcome == "dry-run" ? 0 : 2,
                    ["--stage-content-update", var zip, var sha] => StudioUpdates.Stage(zip, sha).Length == 40 ? 0 : 2,
                    ["--verify-selected-build", var commit] => StudioUpdates.Select(bundle).Commit == commit ? 0 : 2,
                    ["--use-bundled-build"] => RestoreBundled(),
                    _ => 2
                };
            }
            ApplicationConfiguration.Initialize();
            Application.Run(new EngineWindow(StudioUpdates.Select(bundle), bundle));
            return 0;
        }
        catch (Exception ex)
        {
            if (!check) MessageBox.Show(ex.Message, "TGG Engine Studio", MessageBoxButtons.OK, MessageBoxIcon.Error);
            return 2;
        }
    }
}

internal sealed class EngineWindow : Form
{
    private const string ReferenceTutorial = "https://www.youtube.com/watch?v=bJE2dUhmun8&t=2954s";
    private const string SiteHost = "tgg-engine-studio.local";
    private const string StudioPath = "https://" + SiteHost + "/game-studio/index.html";
    private readonly WebView2 view = new() { Dock = DockStyle.Fill, DefaultBackgroundColor = Color.FromArgb(16, 23, 34) };
    private readonly ToolStrip tools = new() { GripStyle = ToolStripGripStyle.Hidden };
    private readonly ToolStripLabel status = new();
    private readonly EnginePackage bundle;
    private readonly EnginePackage original;
    private readonly CancellationTokenSource deliveryStop = new();
    private readonly System.Windows.Forms.Timer deliveryTimer = new() { Interval = 60_000 };
    private bool deliveryBusy;
    private string? lastFailedReceipt;
    private int transientFailures;
    private readonly ToolStripButton runLocalQa = new("Run Next Test");
    private readonly ToolStripButton watchLocalQa = new("Watch QA") { CheckOnClick = true };
    private readonly ToolStripButton stopLocalQa = new("Stop Test") { Enabled = false };
    private readonly ToolStripButton showLocalQa = new("QA Receipt") { Enabled = false };
    private readonly ToolStripLabel localQaStatus = new();
    private CancellationTokenSource? localQaStop;
    private StudioLocalQa.Result? lastLocalQa;
    private bool localQaAttempted;
    private bool closeAfterLocalQa;
    private readonly ToolStripLabel deliveryStatus = new();
    private (Rectangle Bounds, FormWindowState State, FormBorderStyle Border)? presentation;

    private static bool Local(Uri? url) =>
        url is { IsAbsoluteUri: true, Scheme: "https", IsDefaultPort: true } &&
        url.Host.Equals(SiteHost, StringComparison.OrdinalIgnoreCase) && string.IsNullOrEmpty(url.UserInfo);

    // Normal browser saves never enter this app's profile. Even in this separate
    // profile, the World entrypoint can only load the explicit disposable room.
    private static bool AllowedNavigation(string address, bool blankFrame = false)
    {
        if (blankFrame && address == "about:blank") return true;
        if (!Uri.TryCreate(address, UriKind.Absolute, out var url) || !Local(url)) return false;
        if (!url.AbsolutePath.Equals("/world.html", StringComparison.OrdinalIgnoreCase)) return true;
        return blankFrame && Regex.IsMatch(url.Query, @"(?:^\?|&)beta-room=[a-f0-9]{32}(?:&|$)")
            && Regex.IsMatch(url.Query, @"(?:^\?|&)mission-preview=digital-mindset(?:&|$)");
    }

    internal EngineWindow(EnginePackage package, EnginePackage original)
    {
        bundle = package;
        this.original = original;
        Text = "TGG Engine Studio 2027";
        MinimumSize = new Size(840, 570);
        Size = new Size(1350, 860);
        BackColor = Color.FromArgb(16, 23, 34);
        StartPosition = FormStartPosition.CenterScreen;
        var studio = new ToolStripButton("Game Studio");
        var editor = new ToolStripButton("Playtest / Live Editor");
        var production = new ToolStripButton("Production Tools");
        var reference = new ToolStripButton("Reference tutorial");
        reference.Click += (_, _) =>
        {
            try
            {
                System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo(ReferenceTutorial) { UseShellExecute = true });
            }
            catch (Exception)
            {
                MessageBox.Show("Could not open the tutorial in your default browser.", Text,
                    MessageBoxButtons.OK, MessageBoxIcon.Information);
            }
        };
        studio.Click += (_, _) => Navigate("");
        editor.Click += (_, _) => Navigate("#shared-test-room");
        production.Click += (_, _) => Navigate("#production-tools");
        var updates = new ToolStripDropDownButton("Updates");
        updates.DropDownItems.Add("Stage verified content ZIP…", null, async (_, _) => await StageUpdate());
        updates.DropDownItems.Add("Use bundled version next launch", null, (_, _) =>
        {
            try
            {
                StudioUpdates.Rollback();
                MessageBox.Show(this, "The bundled build will be used next launch. This session is unchanged.");
            }
            catch (Exception ex) { MessageBox.Show(this, ex.Message, "TGG update"); }
        });
        runLocalQa.ToolTipText = "Run the three checks in the disposable queue once for this build.";
        watchLocalQa.ToolTipText = "Open separate Chromium windows to watch. Off by default.";
        runLocalQa.Click += async (_, _) => await StartLocalQa();
        stopLocalQa.Click += (_, _) => { localQaStatus.Text = "Stopping QA…"; localQaStop?.Cancel(); };
        showLocalQa.Click += (_, _) => OpenLocalQaReceipt();
        status.Text = "Opening local studio…";
        tools.Items.AddRange(new ToolStripItem[] { studio, editor, production, reference, updates,
            new ToolStripSeparator(), runLocalQa, watchLocalQa, stopLocalQa, showLocalQa, localQaStatus,
            new ToolStripSeparator(), status, deliveryStatus });
        tools.Enabled = false;
        Controls.Add(view);
        Controls.Add(tools);
        tools.Dock = DockStyle.Top;
        Shown += async (_, _) =>
        {
            await OpenStudio();
            if (IsDisposed) return;
            deliveryTimer.Start();
            await CheckDelivery();
        };
        deliveryTimer.Tick += async (_, _) => await CheckDelivery();
        FormClosing += (_, eventArgs) => {
            if (localQaStop is null) return;
            eventArgs.Cancel = true;
            closeAfterLocalQa = true;
            localQaStatus.Text = "Stopping QA before closing…";
            localQaStop.Cancel();
        };
        FormClosed += (_, _) => { deliveryStop.Cancel(); deliveryTimer.Dispose(); };
    }

    private async Task StartLocalQa()
    {
        if (localQaStop is not null) return;
        if (localQaAttempted && MessageBox.Show(this,
            "This build was already tested in this Studio session. Start the three disposable checks again?",
            "Repeat local QA", MessageBoxButtons.YesNo, MessageBoxIcon.Question) != DialogResult.Yes) return;
        using var stop = new CancellationTokenSource();
        localQaStop = stop;
        runLocalQa.Enabled = watchLocalQa.Enabled = false;
        stopLocalQa.Enabled = true;
        localQaStatus.Text = "Starting disposable QA…";
        try
        {
            var progress = new Progress<string>(value => {
                if (!IsDisposed && !stop.IsCancellationRequested) localQaStatus.Text = value;
            });
            lastLocalQa = await StudioLocalQa.Run(bundle, watchLocalQa.Checked, false, progress, stop.Token);
            localQaAttempted = true;
            showLocalQa.Enabled = true;
            localQaStatus.Text = lastLocalQa.Outcome switch {
                "pass" => "Local QA: 3 checks passed",
                "fail" => "Local QA: see failed check",
                _ => "Local QA stopped"
            };
        }
        catch (OperationCanceledException) { localQaStatus.Text = "Local QA stopped"; }
        catch (InvalidOperationException error) { localQaStatus.Text = error.Message; }
        catch (Exception) { localQaStatus.Text = "Local QA blocked; no verified result"; }
        finally
        {
            localQaStop = null;
            runLocalQa.Enabled = watchLocalQa.Enabled = true;
            runLocalQa.Text = localQaAttempted ? "Run QA Again…" : "Run Next Test";
            stopLocalQa.Enabled = false;
            if (closeAfterLocalQa && IsHandleCreated && !IsDisposed) BeginInvoke(new Action(Close));
        }
    }

    private void OpenLocalQaReceipt()
    {
        if (lastLocalQa is null) return;
        using var dialog = new Form { Text = "Local QA receipt", Width = 760, Height = 520,
            StartPosition = FormStartPosition.CenterParent };
        var location = new TextBox { Text = lastLocalQa.Directory, ReadOnly = true, Dock = DockStyle.Top };
        var contents = new TextBox { Text = lastLocalQa.ReceiptText, ReadOnly = true,
            Multiline = true, WordWrap = false, Dock = DockStyle.Fill, ScrollBars = ScrollBars.Both };
        dialog.Controls.Add(contents);
        dialog.Controls.Add(location);
        dialog.ShowDialog(this);
    }

    private async Task CheckDelivery()
    {
        if (deliveryBusy || deliveryStop.IsCancellationRequested || !File.Exists(StudioBandwidth.ApprovalPath))
            return;
        deliveryBusy = true;
        string? receiptKey = null;
        try
        {
            var approval = new FileInfo(StudioBandwidth.ApprovalPath);
            receiptKey = approval.LastWriteTimeUtc.Ticks.ToString() + ":" + approval.Length;
            if (receiptKey != lastFailedReceipt) transientFailures = 0;
            if (transientFailures >= 5) return;
            var commit = await Task.Run(() => StudioBandwidth.Prepare(original, deliveryStop.Token));
            if (!IsDisposed && commit is not null)
                deliveryStatus.Text = "Update " + commit[..7] + " ready for next launch";
            lastFailedReceipt = null;
            transientFailures = 0;
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or
            InvalidDataException or System.Text.Json.JsonException or HttpRequestException or
            OperationCanceledException or KeyNotFoundException or InvalidOperationException or ArgumentException)
        {
            if (!IsDisposed && !deliveryStop.IsCancellationRequested)
            {
                lastFailedReceipt = receiptKey;
                // Invalid receipts won't improve with retries. Interrupted transfers can resume.
                transientFailures = ex is InvalidDataException or System.Text.Json.JsonException ? 5 : transientFailures + 1;
                deliveryStatus.Text = transientFailures >= 5
                    ? "Auto-update paused; verified ZIP still available"
                    : "Update paused; retrying in the background";
            }
        }
        finally { deliveryBusy = false; }
    }

    private async Task StageUpdate()
    {
        using var file = new OpenFileDialog { Filter = "TGG Studio content ZIP (*.zip)|*.zip" };
        if (file.ShowDialog(this) != DialogResult.OK) return;
        using var prompt = new Form { Text = "Verify Studio update", Width = 580, Height = 165,
            StartPosition = FormStartPosition.CenterParent, FormBorderStyle = FormBorderStyle.FixedDialog,
            MinimizeBox = false, MaximizeBox = false };
        var text = new TextBox { Dock = DockStyle.Top, MaxLength = 70 };
        var label = new Label { Text = "Paste the SHA-256 from the trusted TGG build receipt (not from inside the ZIP).",
            Dock = DockStyle.Top, Height = 29 };
        var ok = new Button { Text = "Verify and stage", DialogResult = DialogResult.OK, Dock = DockStyle.Bottom };
        var cancel = new Button { Text = "Cancel", DialogResult = DialogResult.Cancel, Dock = DockStyle.Bottom };
        prompt.Controls.Add(text);
        prompt.Controls.Add(label);
        prompt.Controls.Add(cancel);
        prompt.Controls.Add(ok);
        prompt.AcceptButton = ok;
        prompt.CancelButton = cancel;
        if (prompt.ShowDialog(this) != DialogResult.OK) return;
        status.Text = "Verifying update…";
        var digest = text.Text.Trim();
        var path = file.FileName;
        try
        {
            var commit = await Task.Run(() => StudioUpdates.Stage(path, digest));
            status.Text = "Update " + commit[..7] + " staged for next launch";
        }
        catch (Exception ex)
        {
            status.Text = "Update not applied";
            MessageBox.Show(this, ex.Message, "TGG update");
        }
    }

    // Web content requests fullscreen for its existing beta room. Expand the
    // same native window onto its current display and keep the WebView alive.
    private void SetPresentation(bool enabled)
    {
        if (enabled && presentation is null)
        {
            var screen = Screen.FromControl(this);
            presentation = (WindowState == FormWindowState.Normal ? Bounds : RestoreBounds, WindowState, FormBorderStyle);
            WindowState = FormWindowState.Normal;
            FormBorderStyle = FormBorderStyle.None;
            tools.Visible = false;
            Bounds = screen.Bounds;
        }
        else if (!enabled && presentation is { } previous)
        {
            presentation = null;
            FormBorderStyle = previous.Border;
            Bounds = previous.Bounds;
            WindowState = previous.State;
            tools.Visible = true;
        }
    }

    private void Navigate(string section)
    {
        view.CoreWebView2?.Navigate(StudioPath + section);
    }

    private async Task OpenStudio()
    {
        try
        {
            // Build-specific browser data; no access to Chrome/Edge profile or game saves.
            var profile = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                "TGG", "EngineStudio", "DisposableProfiles", bundle.Commit);
            Directory.CreateDirectory(profile);
            var environment = await CoreWebView2Environment.CreateAsync(null, profile);
            await view.EnsureCoreWebView2Async(environment);
            var web = view.CoreWebView2;
            web.Settings.AreDevToolsEnabled = false;
            web.Settings.AreHostObjectsAllowed = false;
            web.Settings.IsWebMessageEnabled = false;
            web.Settings.IsPasswordAutosaveEnabled = false;
            web.Settings.IsGeneralAutofillEnabled = false;
            web.Settings.IsStatusBarEnabled = false;
            web.Settings.AreDefaultContextMenusEnabled = false;
            web.SetVirtualHostNameToFolderMapping(SiteHost, bundle.Root, CoreWebView2HostResourceAccessKind.Deny);
            web.ContainsFullScreenElementChanged += (_, _) => SetPresentation(web.ContainsFullScreenElement);
            web.NavigationStarting += (_, e) => { e.Cancel = !AllowedNavigation(e.Uri); };
            web.FrameNavigationStarting += (_, e) => { e.Cancel = !AllowedNavigation(e.Uri, blankFrame: true); };
            web.NewWindowRequested += (_, e) => e.Handled = true;
            web.PermissionRequested += (_, e) => e.State = CoreWebView2PermissionState.Deny;
            web.AddWebResourceRequestedFilter("*", CoreWebView2WebResourceContext.All);
            web.WebResourceRequested += (_, e) =>
            {
                if (!Uri.TryCreate(e.Request.Uri, UriKind.Absolute, out var resource)) return;
                if (Local(resource) || resource.Scheme is "data" or "blob" or "about") return;
                e.Response = environment.CreateWebResourceResponse(null, 403, "External resource disabled", "");
            };
            web.NavigationCompleted += (_, e) =>
            {
                if (!e.IsSuccess) status.Text = "Local page did not load (" + e.WebErrorStatus + ").";
                else status.Text = "Local studio · " + bundle.Commit[..7] + " · isolated test saves";
            };
            tools.Enabled = true;
            Navigate("");
        }
        catch (WebView2RuntimeNotFoundException)
        {
            MessageBox.Show("The Microsoft Edge WebView2 Runtime is required. No game data was changed.",
                Text, MessageBoxButtons.OK, MessageBoxIcon.Information);
            Close();
        }
        catch (Exception ex)
        {
            MessageBox.Show(ex.Message, Text, MessageBoxButtons.OK, MessageBoxIcon.Error);
            Close();
        }
    }
}
