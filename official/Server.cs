// Официалният сървър без прозорец: иконка до часовника, прозорец със записа и меню. Пуска node.exe boot.mjs скрито.
// Затварянето с X само скрива прозореца. Спирането праща Ctrl+C, както в старата конзола, и чака резервното копие.
// Zemia681-server.exe [--skrito | --spri]   Сглобява се от tools/server-zip.mjs с вградения компилатор на .NET Framework (C# 5).
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Net;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Windows.Forms;
using Microsoft.Win32;

[assembly: AssemblyTitle("681: Земя на змейове, официален сървър")]
[assembly: AssemblyProduct("681: Земя на змейове")]
[assembly: AssemblyVersion("1.0.0.0")]

static class Program {
  [STAThread] static void Main(string[] a) {
    bool stop = Array.IndexOf(a, "--spri") >= 0, first; string id = Id();
    using (EventWaitHandle show = new EventWaitHandle(false, EventResetMode.AutoReset, "Local\\Z681-show-" + id))
    using (EventWaitHandle end = new EventWaitHandle(false, EventResetMode.AutoReset, "Local\\Z681-stop-" + id))
    using (Mutex one = new Mutex(true, "Local\\Z681-server-" + id, out first)) {
      if (!first) { (stop ? end : show).Set(); return; } // вече работи: само му казваме
      if (stop) return;
      Application.EnableVisualStyles(); Application.SetCompatibleTextRenderingDefault(false);
      Application.Run(new Server(Array.IndexOf(a, "--skrito") >= 0, show, end)); GC.KeepAlive(one);
    }
  }
  static string Id() { uint h = 2166136261; foreach (char c in Application.StartupPath.ToLowerInvariant()) h = unchecked((h ^ c) * 16777619); return h.ToString("x8"); }
}

class Server : Form {
  const string RUN = @"Software\Microsoft\Windows\CurrentVersion\Run", KEY = "Zemia681-server";
  [DllImport("kernel32.dll", SetLastError = true)] static extern bool AttachConsole(uint pid);
  [DllImport("kernel32.dll")] static extern bool FreeConsole();
  [DllImport("kernel32.dll")] static extern bool SetConsoleCtrlHandler(IntPtr h, bool add);
  [DllImport("kernel32.dll")] static extern bool GenerateConsoleCtrlEvent(uint e, uint group);
  [DllImport("kernel32.dll")] static extern uint SetThreadExecutionState(uint f);
  [DllImport("user32.dll")] static extern bool DestroyIcon(IntPtr h);

  readonly string dir = Application.StartupPath, save, logFile, port = Environment.GetEnvironmentVariable("PORT") ?? "8681";
  readonly NotifyIcon tray = new NotifyIcon(); readonly TextBox log = new TextBox(); readonly Label head = new Label();
  Button newer; readonly CheckBox self = new CheckBox(); volatile string found; DateTime pressed = DateTime.MinValue;
  readonly ToolStripMenuItem state = new ToolStripMenuItem(), auto = new ToolStripMenuItem("Тръгва с Windows"), link = new ToolStripMenuItem("Копирай линка за приятели");
  readonly System.Windows.Forms.Timer tick = new System.Windows.Forms.Timer(); readonly object gate = new object(); readonly List<string> fresh = new List<string>();
  readonly EventWaitHandle show, end; readonly bool hidden; readonly Dictionary<string, Icon> icons = new Dictionary<string, Icon>();
  Process p; bool stopping, leaving, told; volatile bool up; volatile string url; DateTime again = DateTime.MaxValue, killAt = DateTime.MaxValue, nudge = DateTime.MaxValue; int beat;

  public Server(bool hidden, EventWaitHandle show, EventWaitHandle end) {
    this.hidden = hidden; this.show = show; this.end = end; save = Path.Combine(dir, "save-official"); logFile = Path.Combine(save, "sarvar.log"); Directory.CreateDirectory(save);
    Text = "681: официален сървър"; ClientSize = new Size(860, 460); MinimumSize = new Size(760, 300); StartPosition = FormStartPosition.CenterScreen; Font = new Font("Segoe UI", 10f);
    try { Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath); } catch { }
    head.Dock = DockStyle.Top; head.Height = 44; head.Padding = new Padding(12, 0, 0, 0); head.TextAlign = ContentAlignment.MiddleLeft; head.Font = new Font("Segoe UI", 12f, FontStyle.Bold);
    log.Multiline = true; log.ReadOnly = true; log.Dock = DockStyle.Fill; log.ScrollBars = ScrollBars.Vertical; log.BackColor = Color.FromArgb(28, 26, 24); log.ForeColor = Color.FromArgb(232, 224, 208); log.Font = new Font("Consolas", 10f); log.BorderStyle = BorderStyle.None; log.TabStop = false;
    FlowLayoutPanel row = new FlowLayoutPanel(); row.Dock = DockStyle.Bottom; row.Height = 48; row.Padding = new Padding(8, 7, 0, 0);
    newer = Btn("Провери за нова версия", Renew); row.Controls.Add(newer);
    self.Text = "Обновявай сам"; self.AutoSize = true; self.Margin = new Padding(8, 8, 8, 0); self.Checked = !File.Exists(Path.Combine(save, "rachno.txt")); row.Controls.Add(self);
    self.CheckedChanged += delegate { try { string f = Path.Combine(save, "rachno.txt"); if (self.Checked) File.Delete(f); else File.WriteAllText(f, ""); } catch (Exception e) { Say("Не стана: " + e.Message); } }; row.Controls.Add(Btn("Копирай кода", CopyCode)); row.Controls.Add(Btn("Скрий", delegate { HideIt(); })); row.Controls.Add(Btn("Спри сървъра", AskStop));
    Controls.Add(log); Controls.Add(row); Controls.Add(head);
    ContextMenuStrip m = new ContextMenuStrip(); state.Enabled = false; m.Items.Add(state); m.Items.Add(new ToolStripSeparator());
    m.Items.Add("Покажи прозореца", null, delegate { ShowIt(); }); m.Items.Add("Копирай кода на сървъра", null, delegate { CopyCode(); });
    link.Click += delegate { if (url != null) Copy(url, "Линкът е копиран."); }; m.Items.Add(link);
    m.Items.Add("Резервни копия", null, delegate { string b = Path.Combine(save, "backups"); Directory.CreateDirectory(b); Process.Start("explorer.exe", "\"" + b + "\""); });
    auto.Click += delegate { SetAuto(!IsAuto()); }; m.Items.Add(auto); m.Items.Add(new ToolStripSeparator()); m.Items.Add("Спри сървъра", null, delegate { AskStop(); });
    m.Opening += delegate { auto.Checked = IsAuto(); link.Enabled = url != null; };
    tray.ContextMenuStrip = m; tray.DoubleClick += delegate { ShowIt(); }; tray.Visible = true; Status();
    IntPtr h = Handle; // прозорецът съществува и докато е скрит, за да чува изключването на Windows
    SystemEvents.PowerModeChanged += delegate { Awake(true); };
    tick.Interval = 500; tick.Tick += delegate { Beat(); }; tick.Start(); Awake(true); Begin();
  }
  protected override void SetVisibleCore(bool v) { base.SetVisibleCore(v && (told || !hidden)); }
  protected override void OnShown(EventArgs e) { base.OnShown(e); told = true; AskAuto(); }

  static Button Btn(string t, Action f) { Button b = new Button(); b.Text = t; b.AutoSize = true; b.Height = 32; b.Padding = new Padding(8, 0, 8, 0); b.Click += delegate { f(); }; return b; }
  /** Има ли нова версия, бутонът я слага; няма ли, само проверява. Самата работа е в start.js: чете бележката obnovi.txt. */
  void Renew() {
    string v = found; if (p == null || stopping) return;
    if (v != null && MessageBox.Show(this, "Да сложа ли версия " + v + " на сървъра? Ако има играчи, ще получат предупреждение и ще се върнат сами след минута.", Text, MessageBoxButtons.YesNo, MessageBoxIcon.Question) != DialogResult.Yes) return;
    try { File.WriteAllText(Path.Combine(save, "obnovi.txt"), v != null ? "obnovi" : "proveri"); pressed = DateTime.Now; } catch (Exception e) { Say("Не стана: " + e.Message); }
  }
  /** Компютърът не заспива сам, докато сървърът работи. Екранът може да изгасва. */
  static void Awake(bool on) { SetThreadExecutionState(on ? 0x80000001u : 0x80000000u); }

  void Begin() {
    again = DateTime.MaxValue; string node = Path.Combine(dir, "node.exe");
    try {
      if (File.Exists(logFile) && new FileInfo(logFile).Length > 5000000) { File.Delete(logFile + ".star"); File.Move(logFile, logFile + ".star"); }
      ProcessStartInfo i = new ProcessStartInfo(node, "boot.mjs"); i.WorkingDirectory = dir; i.UseShellExecute = false; i.CreateNoWindow = true; i.RedirectStandardOutput = i.RedirectStandardError = true; i.EnvironmentVariables["Z681_BUTTON"] = "1"; i.StandardOutputEncoding = i.StandardErrorEncoding = Encoding.UTF8;
      p = new Process(); p.StartInfo = i; p.OutputDataReceived += Line; p.ErrorDataReceived += Line; p.Start(); p.BeginOutputReadLine(); p.BeginErrorReadLine();
    } catch (Exception e) { p = null; Say("Сървърът не може да тръгне: " + e.Message + " Разархивирай цялата папка и опитай пак."); again = DateTime.Now.AddSeconds(30); }
  }
  void Line(object s, DataReceivedEventArgs e) { if (e.Data != null) Say(e.Data); }
  void Say(string t) {
    Match m = Regex.Match(t, @"https://[a-z0-9-]+\.trycloudflare\.com"); if (m.Success) url = m.Value; else if (t.Contains("Правя линк") || t.Contains("Линкът не стана")) url = null;
    m = Regex.Match(t, @"Има нова версия (\d+\.\d+\.\d+)"); if (m.Success) found = m.Groups[1].Value; else if (t.StartsWith("Свалена е версия") || t.StartsWith("Няма по-нова версия")) found = null;
    lock (gate) { fresh.Add(t); try { File.AppendAllText(logFile, DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss ") + t + "\r\n", Encoding.UTF8); } catch { } }
  }
  void Beat() {
    string[] n; lock (gate) { n = fresh.ToArray(); fresh.Clear(); }
    if (n.Length > 0) { if (log.TextLength > 200000) log.Text = log.Text.Substring(100000); log.AppendText(string.Join("\r\n", n) + "\r\n"); }
    string v = found, w = v != null ? "Обнови до " + v : "Провери за нова версия"; newer.Enabled = p != null && !stopping && DateTime.Now > pressed.AddSeconds(5);
    if (newer.Text != w) { newer.Text = w; newer.Font = new Font(Font, v != null ? FontStyle.Bold : FontStyle.Regular); if (v != null) tray.ShowBalloonTip(8000, "Има нова версия " + v, "Отвори прозореца на сървъра и натисни „Обнови“.", ToolTipIcon.Info); }
    if (show.WaitOne(0)) ShowIt(); if (end.WaitOne(0)) Stop();
    if (p != null && p.HasExited) {
      int code = p.ExitCode; p.Dispose(); p = null; up = false; url = null;
      if (stopping) { Leave(); return; }
      if (code == 3) { stopping = true; tick.Stop(); Status(); MessageBox.Show("Сървърът вече работи в друг прозорец. Затвори него (Ctrl+C) и пусни този пак.", Text, MessageBoxButtons.OK, MessageBoxIcon.Information); Leave(); return; }
      Say("Сървърът спря. Пускам го пак след 10 секунди."); again = DateTime.Now.AddSeconds(10);
    }
    if (stopping && p == null) { Leave(); return; }
    if (stopping && p != null && DateTime.Now > nudge) { nudge = DateTime.Now.AddSeconds(15); CtrlC(); }
    if (DateTime.Now > killAt) { killAt = DateTime.MaxValue; Say("Сървърът не спря навреме. Затварям го."); Kill(); }
    if (DateTime.Now > again && !stopping) Begin();
    if (beat++ % 10 == 0) ThreadPool.QueueUserWorkItem(delegate { up = Ask(); });
    Status();
  }
  bool Ask() { try { HttpWebRequest r = (HttpWebRequest)WebRequest.Create("http://127.0.0.1:" + port + "/world"); r.Proxy = null; r.Timeout = 3000; using (WebResponse w = r.GetResponse()) return true; } catch { return false; } }
  void Status() {
    string s = stopping ? "Спира и записва..." : up ? "Работи" : "Тръгва...", t = "Официален сървър: " + s; Color c = stopping ? Color.Gray : up ? Color.FromArgb(70, 190, 90) : Color.FromArgb(235, 170, 40);
    if (head.Text == t) return; head.Text = state.Text = tray.Text = t; head.ForeColor = up && !stopping ? Color.FromArgb(30, 120, 50) : Color.FromArgb(120, 80, 10); tray.Icon = Dot(s, c);
  }
  Icon Dot(string k, Color c) {
    Icon i; if (icons.TryGetValue(k, out i)) return i;
    using (Bitmap b = new Bitmap(32, 32)) { using (Graphics g = Graphics.FromImage(b)) using (SolidBrush f = new SolidBrush(c)) { g.SmoothingMode = System.Drawing.Drawing2D.SmoothingMode.AntiAlias; if (Icon != null) g.DrawIcon(Icon, new Rectangle(0, 0, 32, 32)); g.FillEllipse(Brushes.White, 15, 15, 17, 17); g.FillEllipse(f, 17, 17, 13, 13); } IntPtr h = b.GetHicon(); i = (Icon)Icon.FromHandle(h).Clone(); DestroyIcon(h); }
    icons[k] = i; return i;
  }

  void ShowIt() { told = true; Show(); if (WindowState == FormWindowState.Minimized) WindowState = FormWindowState.Normal; Activate(); }
  void HideIt() { Hide(); tray.ShowBalloonTip(4000, "Сървърът продължава да работи", "Иконката е до часовника. Спира се от нея, с десен бутон.", ToolTipIcon.Info); }
  void Copy(string t, string ok) { try { Clipboard.SetText(t); tray.ShowBalloonTip(3000, "Копирано", ok, ToolTipIcon.Info); } catch { MessageBox.Show(t, Text); } }
  void CopyCode() { string f = Path.Combine(save, "kod-na-sarvara.txt"); if (File.Exists(f)) { Match m = Regex.Match(File.ReadAllText(f), "[0-9a-fA-F]{64}"); if (m.Success) { Copy(m.Value, "Прати кода на Claude. Не е таен."); return; } } MessageBox.Show("Кодът още не е готов. Изчакай сървъра да тръгне.", Text); }

  /** Със своя запис в Run, за да не мига черен прозорец. Старият файл в Startup от конзолния сървър се заменя. */
  static string OldAuto() { return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Startup), "Zemia681-server.cmd"); }
  static bool IsAuto() { using (RegistryKey k = Registry.CurrentUser.OpenSubKey(RUN)) return k != null && k.GetValue(KEY) != null; }
  void SetAuto(bool on) { try { using (RegistryKey k = Registry.CurrentUser.CreateSubKey(RUN)) { if (on) k.SetValue(KEY, "\"" + Application.ExecutablePath + "\" --skrito"); else k.DeleteValue(KEY, false); } File.Delete(OldAuto()); File.WriteAllText(Path.Combine(save, "autostart.txt"), on ? "да" : "не"); } catch (Exception e) { MessageBox.Show("Не стана: " + e.Message, Text); } }
  void AskAuto() {
    if (Environment.GetEnvironmentVariable("CI") != null) return;
    if (File.Exists(OldAuto()) || IsAuto()) { SetAuto(true); return; } if (File.Exists(Path.Combine(save, "autostart.txt"))) return;
    SetAuto(MessageBox.Show(this, "Да тръгва ли сървърът сам при включване на компютъра?", Text, MessageBoxButtons.YesNo, MessageBoxIcon.Question) == DialogResult.Yes);
  }

  void AskStop() { if (!stopping && MessageBox.Show("Да спра ли сървъра? Играчите ще излязат, а героите се записват.", Text, MessageBoxButtons.YesNo, MessageBoxIcon.Warning, MessageBoxDefaultButton.Button2) == DialogResult.Yes) Stop(); }
  void Stop() { if (stopping) return; stopping = true; again = DateTime.MaxValue; Status(); if (p == null) return; Say("Спирам. Изчакай резервното копие."); killAt = DateTime.Now.AddSeconds(90); try { File.WriteAllText(Path.Combine(save, "spri.txt"), ""); } catch { } nudge = DateTime.Now.AddSeconds(8); CtrlC(); }
  void CtrlC() { try { if (p == null || p.HasExited) return; FreeConsole(); if (!AttachConsole((uint)p.Id)) { Say("Няма връзка с конзолата: " + Marshal.GetLastWin32Error()); return; } SetConsoleCtrlHandler(IntPtr.Zero, true); GenerateConsoleCtrlEvent(0, 0); System.Threading.Thread.Sleep(400); /* сигналът тръгва отделно; рано откачена конзола го губи */ FreeConsole(); } catch (Exception e) { Say(e.Message); } }
  void Kill() { try { if (p == null || p.HasExited) return; ProcessStartInfo i = new ProcessStartInfo("taskkill", "/T /F /PID " + p.Id); i.CreateNoWindow = true; i.UseShellExecute = false; Process.Start(i).WaitForExit(5000); } catch { } }
  void Leave() { if (leaving) return; leaving = true; tick.Stop(); tray.Visible = false; Awake(false); Application.Exit(); }
  protected override void OnFormClosing(FormClosingEventArgs e) {
    if (!leaving && e.CloseReason == CloseReason.UserClosing) { e.Cancel = true; HideIt(); return; }
    if (!leaving && e.CloseReason == CloseReason.TaskManagerClosing) { e.Cancel = true; Stop(); return; } // „Край на задачата“: спира, но записва
    if (!leaving && e.CloseReason == CloseReason.WindowsShutDown && p != null) { Stop(); try { p.WaitForExit(4000); } catch { } tray.Visible = false; }
    base.OnFormClosing(e);
  }
}
