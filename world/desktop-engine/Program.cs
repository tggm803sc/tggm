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
                    ["--queue-one-test-step"] => StudioControlPipe.WalkOnce(),
                    ["--check-control-pipe"] => StudioControlPipe.Check(),
                    ["--stage-content-update", var zip, var sha] => StudioUpdates.Stage(zip, sha).Length == 40 ? 0 : 2,
                    ["--verify-selected-build", var commit] => StudioUpdates.Select(bundle).Commit == commit ? 0 : 2,
                    ["--use-bundled-build"] => RestoreBundled(),
                    _ => 2
                };
            }
            ApplicationConfiguration.Initialize();
            Application.Run(new EngineWindow(StudioUpdates.Select(bundle)));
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
    private const string SiteHost = "tgg-engine-studio.local";
    private const string StudioPath = "https://" + SiteHost + "/game-studio/index.html";
    private readonly WebView2 view = new() { Dock = DockStyle.Fill, DefaultBackgroundColor = Color.FromArgb(16, 23, 34) };
    private readonly ToolStrip tools = new() { GripStyle = ToolStripGripStyle.Hidden };
    private readonly ToolStripLabel status = new();
    private readonly EnginePackage bundle;
    private CancellationTokenSource? walkPermit;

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

    internal EngineWindow(EnginePackage package)
    {
        bundle = package;
        Text = "TGG Engine Studio 2027";
        MinimumSize = new Size(840, 570);
        Size = new Size(1350, 860);
        BackColor = Color.FromArgb(16, 23, 34);
        StartPosition = FormStartPosition.CenterScreen;
        var studio = new ToolStripButton("Game Studio");
        var editor = new ToolStripButton("Playtest / Live Editor");
        var production = new ToolStripButton("Production Tools");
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
        var control = new ToolStripButton("Allow one test step");
        control.Click += async (_, _) => await AllowOneStep();
        FormClosing += (_, _) => walkPermit?.Cancel();
        status.Text = "Opening local studio…";
        tools.Items.AddRange(new ToolStripItem[] { studio, editor, production, updates, control, new ToolStripSeparator(), status });
        tools.Enabled = false;
        Controls.Add(view);
        Controls.Add(tools);
        tools.Dock = DockStyle.Top;
        Shown += async (_, _) => await OpenStudio();
    }

    private async Task AllowOneStep()
    {
        if (walkPermit is not null) { walkPermit.Cancel(); return; }
        using var slot = new CancellationTokenSource(TimeSpan.FromSeconds(30));
        walkPermit = slot;
        status.Text = "Waiting for one private test step. Click Allow one test step again to cancel.";
        try
        {
            bool queued = await StudioControlPipe.ReceiveOnceAsync(async () =>
            {
                if (slot.IsCancellationRequested || IsDisposed || view.CoreWebView2 is not { } web ||
                    !Uri.TryCreate(web.Source, UriKind.Absolute, out var address) || !Local(address) ||
                    address.AbsolutePath != "/game-studio/index.html") return false;
                // Constant script and constant action. No coordinates, arbitrary code, or keys.
                var reply = await web.ExecuteScriptAsync("""
                    (() => {
                      const host = document.querySelector('[data-beta-room]');
                      const result = { queued: false };
                      if (host) host.dispatchEvent(new CustomEvent('tgg-studio-one-test-step', { detail: result }));
                      return result.queued === true;
                    })()
                    """);
                return reply == "true";
            }, slot.Token);
            if (!IsDisposed) status.Text = queued ? "Test step queued. Verify movement in the game." : "Test step declined.";
        }
        catch (OperationCanceledException) { if (!IsDisposed) status.Text = "Test-step permission ended."; }
        catch (Exception) { if (!IsDisposed) status.Text = "Test control unavailable."; }
        finally { walkPermit = null; }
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
