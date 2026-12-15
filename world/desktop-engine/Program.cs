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
    [STAThread]
    private static int Main(string[] args)
    {
        bool check = args.Length == 1 && args[0] == "--validate-package";
        try
        {
            var bundle = EnginePackage.Read(Path.GetFullPath(Path.Combine(AppContext.BaseDirectory, "web")));
            if (check) return 0;
            ApplicationConfiguration.Initialize();
            Application.Run(new EngineWindow(bundle));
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
        status.Text = "Opening local studio…";
        tools.Items.AddRange(new ToolStripItem[] { studio, editor, production, new ToolStripSeparator(), status });
        tools.Enabled = false;
        Controls.Add(view);
        Controls.Add(tools);
        tools.Dock = DockStyle.Top;
        Shown += async (_, _) => await OpenStudio();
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
