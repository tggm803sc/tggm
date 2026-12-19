using System;
using System.Diagnostics;
using System.IO;
using System.Net.Sockets;
using System.Threading;

class TGGDesktopCodexLauncher {
    static bool IsPortOpen(string host, int port) {
        try {
            using (var client = new TcpClient()) {
                var ar = client.BeginConnect(host, port, null, null);
                if (!ar.AsyncWaitHandle.WaitOne(250, false)) return false;
                client.EndConnect(ar);
                return true;
            }
        } catch { return false; }
    }

    static void Main() {
        string repoDir = @"C:\Users\mjaco\tggm";
        if (!IsPortOpen("127.0.0.1", 4173) && Directory.Exists(repoDir)) {
            var vite = new ProcessStartInfo("cmd.exe", "/c cd /d \"" + repoDir + "\" && npm --prefix world run dev -- --host 0.0.0.0 --port 4173") {
                WindowStyle = ProcessWindowStyle.Hidden,
                CreateNoWindow = true,
                UseShellExecute = false
            };
            Process.Start(vite);
            for (int i = 0; i < 20 && !IsPortOpen("127.0.0.1", 4173); i++) Thread.Sleep(300);
        }

        if (!IsPortOpen("127.0.0.1", 11434)) {
            try {
                var ollama = new ProcessStartInfo("ollama", "serve") {
                    WindowStyle = ProcessWindowStyle.Hidden,
                    CreateNoWindow = true,
                    UseShellExecute = false
                };
                Process.Start(ollama);
            } catch {}
        }

        string appUrl = "http://localhost" + ":4173/tgg-desktop.html";
        string edge = @"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe";
        if (!File.Exists(edge)) edge = "msedge.exe";

        Process.Start(new ProcessStartInfo(edge, "--app=" + appUrl + " --window-size=1360,840") { UseShellExecute = true });
    }
}
