using System;
using System.Diagnostics;
using System.IO;
using System.IO.MemoryMappedFiles;
using System.Net;
using System.Net.Sockets;
using System.Reflection;
using System.Text;
using System.Threading;
using System.Windows.Forms;

[assembly: AssemblyTitle("Astra")]
[assembly: AssemblyProduct("Astra Particles")]
[assembly: AssemblyDescription("手势粒子 · 本地启动器")]
[assembly: AssemblyVersion("1.0.0.0")]

namespace Astra {
    public static class Launcher {
        const int PreferredPort = 43721;
        const int IdleSeconds = 180;
        static string webRoot;
        static int port;
        static int idle;
        static TcpListener server;

        [STAThread]
        public static int Main(string[] args) {
            return Run(AppDomain.CurrentDomain.BaseDirectory, Array.IndexOf(args, "--no-open") < 0);
        }

        // The fallback launcher compiles this same file into memory with Windows PowerShell.
        public static int Run(string directory, bool openBrowser) {
            try {
                webRoot = Path.GetFullPath(Path.Combine(directory, "web")) + Path.DirectorySeparatorChar;
                if (!File.Exists(Path.Combine(webRoot, "index.html")))
                    throw new FileNotFoundException("找不到 web 文件夹中的 index.html。请保留项目的完整目录。");
                string key = @"Local\AstraParticles." + InstallationKey(webRoot);
                using (var gate = new Mutex(false, key + ".startup"))
                using (var shared = MemoryMappedFile.CreateOrOpen(key + ".active", 16))
                using (var state = shared.CreateViewAccessor()) {
                    try {
                        if (!gate.WaitOne(6000)) throw new TimeoutException("启动超时，请稍后重试。");
                    }
                    catch (AbandonedMutexException) { }
                    try {
                        int existing = state.ReadInt32(0);
                        bool reuse = existing > 0 && existing <= 65535 && Alive(existing);
                        if (reuse) port = existing;
                        else {
                            StartListener();
                            state.Write(0, port);
                        }
                        if (openBrowser) {
                            long now = DateTime.UtcNow.Ticks;
                            long delta = now - state.ReadInt64(8);
                            if (!reuse || delta < 0 || delta > TimeSpan.FromSeconds(1.5).Ticks) {
                                OpenBrowser("http://127.0.0.1:" + port + "/");
                                state.Write(8, now);
                            }
                        }
                        if (reuse) return 0;
                    }
                    finally { gate.ReleaseMutex(); }

                    // Count awake seconds only. Sleeping and resuming Windows must not
                    // expire an active page midway through a session.
                    while (Volatile.Read(ref idle) < IdleSeconds) {
                        Thread.Sleep(1000);
                        Interlocked.Increment(ref idle);
                    }
                }
                return 0;
            }
            catch (Exception e) {
                if (openBrowser)
                    MessageBox.Show(e.Message, "Astra · 启动失败", MessageBoxButtons.OK, MessageBoxIcon.Error);
                else Console.Error.WriteLine(e.Message);
                return 1;
            }
            finally { if (server != null) server.Stop(); }
        }

        static string InstallationKey(string path) {
            uint id = 2166136261;
            foreach (char c in path.ToUpperInvariant()) id = unchecked((id ^ c) * 16777619);
            return id.ToString("X8");
        }

        static bool Alive(int candidate) {
            try {
                var req = (HttpWebRequest)WebRequest.Create("http://127.0.0.1:" + candidate + "/_ping");
                req.Proxy = null;
                req.AllowAutoRedirect = false;
                req.Timeout = req.ReadWriteTimeout = 1500;
                using (var response = (HttpWebResponse)req.GetResponse())
                    return response.StatusCode == HttpStatusCode.NoContent && response.Headers["X-Astra"] == "local";
            }
            catch (WebException) { return false; }
        }

        static void StartListener() {
            for (int attempt = 0; ; attempt++) {
                server = new TcpListener(IPAddress.Loopback, attempt < 12 ? PreferredPort + attempt : 0);
                server.ExclusiveAddressUse = true;
                try { server.Start(64); break; }
                catch (SocketException) {
                    server.Stop();
                    if (attempt >= 12) throw;
                }
            }
            port = ((IPEndPoint)server.LocalEndpoint).Port;
            var thread = new Thread(AcceptLoop);
            thread.IsBackground = true;
            thread.Start();
        }

        static void AcceptLoop() {
            for (;;) {
                try {
                    var client = server.AcceptTcpClient();
                    ThreadPool.QueueUserWorkItem(HandleClient, client);
                }
                catch (SocketException) { return; }
                catch (ObjectDisposedException) { return; }
                catch (InvalidOperationException) { return; }
            }
        }

        static void OpenBrowser(string url) {
            string[] roots = {
                Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles),
                Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86),
                Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData)
            };
            foreach (string app in new [] {
                @"Google\Chrome\Application\chrome.exe",
                @"Microsoft\Edge\Application\msedge.exe"
            }) {
                foreach (string root in roots) {
                    if (String.IsNullOrEmpty(root)) continue;
                    string exe = Path.Combine(root, app);
                    if (!File.Exists(exe)) continue;
                    try {
                        Process.Start(new ProcessStartInfo(exe, "--new-window " + url) { UseShellExecute = false });
                        return;
                    }
                    catch (System.ComponentModel.Win32Exception) { }
                }
            }
            Process.Start(new ProcessStartInfo(url) { UseShellExecute = true });
        }

        static void HandleClient(object item) {
            using (var client = (TcpClient)item) {
                try {
                    client.ReceiveTimeout = 5000;
                    client.SendTimeout = 15000;
                    using (NetworkStream stream = client.GetStream()) {
                        Serve(stream);
                    }
                }
                catch (IOException) { }
                catch (SocketException) { }
                catch (ObjectDisposedException) { }
                catch (UnauthorizedAccessException) { }
                catch (ArgumentException) { }
                catch (NotSupportedException) { }
                catch (UriFormatException) { }
            }
        }

        static void Serve(NetworkStream stream) {
            var buffer = new byte[16384];
            int bytes = 0;
            string header;
            do {
                if (bytes == buffer.Length) { Status(stream, "431 Request Header Fields Too Large"); return; }
                int read = stream.Read(buffer, bytes, buffer.Length - bytes);
                if (read == 0) return;
                bytes += read;
                header = Encoding.ASCII.GetString(buffer, 0, bytes);
            } while (!header.Contains("\r\n\r\n"));

            string[] lines = header.Split(new[] { "\r\n" }, StringSplitOptions.None);
            string[] request = lines[0].Split(' ');
            if (request.Length != 3 || !request[1].StartsWith("/", StringComparison.Ordinal)) {
                Status(stream, "400 Bad Request"); return;
            }
            bool head = request[0] == "HEAD";
            if (!head && request[0] != "GET") { Status(stream, "405 Method Not Allowed"); return; }
            string host = "", origin = "";
            for (int i = 1; i < lines.Length && lines[i] != ""; i++) {
                if (lines[i].StartsWith("Host:", StringComparison.OrdinalIgnoreCase)) host = lines[i].Substring(5).Trim();
                if (lines[i].StartsWith("Origin:", StringComparison.OrdinalIgnoreCase)) origin = lines[i].Substring(7).Trim();
            }
            if ((host != "127.0.0.1:" + port && host != "localhost:" + port) ||
                (origin != "" && origin != "http://" + host)) { Status(stream, "403 Forbidden"); return; }

            string urlPath = Uri.UnescapeDataString(request[1].Split('?')[0]);
            if (urlPath == "/_ping") {
                Interlocked.Exchange(ref idle, 0);
                Status(stream, "204 No Content");
                return;
            }
            if (urlPath == "/") urlPath = "/index.html";
            string file = ResolveFile(urlPath);
            if (file == null) { Status(stream, "404 Not Found"); return; }
            Interlocked.Exchange(ref idle, 0);
            var info = new FileInfo(file);
            string etag = "\"" + info.LastWriteTimeUtc.Ticks.ToString("x") + "-" + info.Length.ToString("x") + "\"";
            string cache = "Cache-Control: private, no-cache\r\nETag: " + etag + "\r\n";
            if (header.IndexOf("\r\nIf-None-Match: " + etag + "\r\n", StringComparison.OrdinalIgnoreCase) >= 0) {
                WriteHeaders(stream, "304 Not Modified", cache); return;
            }
            using (var f = new FileStream(file, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete)) {
                WriteHeaders(stream, "200 OK", "Content-Type: " + Mime(Path.GetExtension(file)) +
                    "\r\nContent-Length: " + f.Length + "\r\n" + cache);
                if (!head) f.CopyTo(stream);
            }
        }

        static string ResolveFile(string path) {
            string current = webRoot;
            foreach (string name in path.Substring(1).Split('/')) {
                if (String.IsNullOrEmpty(name) || name[0] == '.' || name.EndsWith(".") || name.EndsWith(" ")
                    || name.IndexOfAny(Path.GetInvalidFileNameChars()) != -1) return null;
                current = Path.Combine(current, name);
                if ((!File.Exists(current) && !Directory.Exists(current)) ||
                    (File.GetAttributes(current) & FileAttributes.ReparsePoint) != 0) return null;
            }
            return File.Exists(current) ? current : null;
        }

        static string Mime(string extension) {
            switch (extension.ToLowerInvariant()) {
                case ".html": return "text/html; charset=utf-8";
                case ".js": case ".mjs": return "text/javascript; charset=utf-8";
                case ".css": return "text/css; charset=utf-8";
                case ".json": case ".map": return "application/json";
                case ".svg": return "image/svg+xml";
                case ".webp": return "image/webp";
                case ".jpg": case ".jpeg": return "image/jpeg";
                case ".png": return "image/png";
                case ".gif": return "image/gif";
                case ".ico": return "image/x-icon";
                case ".woff": return "font/woff";
                case ".woff2": return "font/woff2";
                case ".ttf": return "font/ttf";
                case ".wasm": return "application/wasm";
                case ".txt": case ".glsl": return "text/plain; charset=utf-8";
                case ".task": case ".bin": default: return "application/octet-stream";
            }
        }

        static void Status(NetworkStream stream, string status) {
            WriteHeaders(stream, status, "Cache-Control: no-store\r\n" +
                (status.StartsWith("204") ? "" : "Content-Length: 0\r\n"));
        }

        static void WriteHeaders(NetworkStream stream, string status, string fields) {
            byte[] data = Encoding.ASCII.GetBytes("HTTP/1.1 " + status + "\r\nConnection: close\r\n" +
                "X-Astra: local\r\nX-Content-Type-Options: nosniff\r\n" +
                "Cross-Origin-Resource-Policy: same-origin\r\nX-Frame-Options: DENY\r\n" +
                "Referrer-Policy: no-referrer\r\n" + fields + "\r\n");
            stream.Write(data, 0, data.Length);
        }
    }
}