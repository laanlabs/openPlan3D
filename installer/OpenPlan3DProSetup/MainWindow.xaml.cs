using System.Diagnostics;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Text;
using System.Text.Json;
using System.Windows;
using System.Windows.Input;
using Microsoft.Win32;

namespace OpenPlan3DProSetup;

public partial class MainWindow : Window
{
    private const string AppName = "OpenPlan3D Pro";
    private const string AppVersion = "0.9.0-pro";
    private const string ResourceName = "OpenPlan3DPro.app.zip";
    private string _installedDir = "";
    private bool _isInstalling;

    public MainWindow()
    {
        InitializeComponent();
        var localAppData = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
        InstallPathBox.Text = Path.Combine(localAppData, "OpenPlan3D-Pro");
    }

    private void Header_MouseLeftButtonDown(object sender, MouseButtonEventArgs e)
    {
        if (e.ButtonState == MouseButtonState.Pressed) DragMove();
    }

    private void Minimize_Click(object sender, RoutedEventArgs e) => WindowState = WindowState.Minimized;

    private void Close_Click(object sender, RoutedEventArgs e)
    {
        if (_isInstalling)
        {
            var res = MessageBox.Show(
                "La instalación está en curso. ¿Seguro que deseas salir?",
                AppName,
                MessageBoxButton.YesNo,
                MessageBoxImage.Warning);
            if (res != MessageBoxResult.Yes) return;
        }
        Close();
    }

    private void Browse_Click(object sender, RoutedEventArgs e)
    {
        var dialog = new OpenFolderDialog
        {
            Title = "Selecciona la carpeta de instalación de OpenPlan3D Pro",
            InitialDirectory = Directory.Exists(InstallPathBox.Text) ? InstallPathBox.Text : Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
        };
        if (dialog.ShowDialog() == true)
        {
            InstallPathBox.Text = dialog.FolderName;
        }
    }

    private void Log(string message)
    {
        Dispatcher.Invoke(() =>
        {
            LogText.Text += $"[{DateTime.Now:HH:mm:ss}] {message}{Environment.NewLine}";
            LogScroll.ScrollToEnd();
        });
    }

    private void SetProgress(double ratio, string status)
    {
        Dispatcher.Invoke(() =>
        {
            StatusText.Text = status;
            var maxW = Math.Max(12, ProgressPanel.ActualWidth > 0 ? ProgressPanel.ActualWidth : 664);
            ProgressFill.Width = Math.Max(12, Math.Min(maxW, maxW * ratio));
        });
    }

    private async void Install_Click(object sender, RoutedEventArgs e)
    {
        var targetDir = InstallPathBox.Text.Trim();
        if (string.IsNullOrWhiteSpace(targetDir))
        {
            MessageBox.Show("Indica una carpeta de instalación válida.", AppName, MessageBoxButton.OK, MessageBoxImage.Warning);
            return;
        }

        bool desktopSc = DesktopShortcutCheck.IsChecked == true;
        bool startMenuSc = StartMenuShortcutCheck.IsChecked == true;
        bool installDeps = InstallDepsCheck.IsChecked == true;
        bool writeMcp = WriteMcpConfigCheck.IsChecked == true;
        bool launchAfter = LaunchAfterCheck.IsChecked == true;

        _isInstalling = true;
        _installedDir = targetDir;
        WelcomePanel.Visibility = Visibility.Collapsed;
        ProgressPanel.Visibility = Visibility.Visible;
        InstallBtn.IsEnabled = false;
        CancelBtn.IsEnabled = false;

        try
        {
            await Task.Run(() => RunInstall(targetDir, desktopSc, startMenuSc, installDeps, writeMcp));

            _isInstalling = false;
            ProgressPanel.Visibility = Visibility.Collapsed;
            CompletePanel.Visibility = Visibility.Visible;
            InstallBtn.Visibility = Visibility.Collapsed;
            CancelBtn.Visibility = Visibility.Collapsed;
            LaunchNowBtn.Visibility = Visibility.Visible;
            FinishBtn.Visibility = Visibility.Visible;
            InstalledPathText.Text = targetDir;
            McpCmdText.Text = $"node \"{Path.Combine(targetDir, "tooling", "mcp-stdio.mjs")}\"";

            if (launchAfter) LaunchApp(targetDir);
        }
        catch (Exception ex)
        {
            _isInstalling = false;
            CancelBtn.IsEnabled = true;
            SetProgress(1.0, "Error en la instalación");
            Log($"ERROR: {ex.Message}");
            MessageBox.Show($"No se pudo completar la instalación:\n\n{ex.Message}", AppName, MessageBoxButton.OK, MessageBoxImage.Error);
        }
    }

    private void RunInstall(string targetDir, bool desktopSc, bool startMenuSc, bool installDeps, bool writeMcp)
    {
        SetProgress(0.05, "Creando directorio de destino…");
        Directory.CreateDirectory(targetDir);
        Log($"Destino: {targetDir}");

        SetProgress(0.1, "Extrayendo archivos de OpenPlan3D Pro…");
        using var stream = Assembly.GetExecutingAssembly().GetManifestResourceStream(ResourceName)
            ?? throw new InvalidOperationException("No se encontró el paquete integrado OpenPlan3DPro.app.zip.");
        using var archive = new ZipArchive(stream, ZipArchiveMode.Read);
        int total = Math.Max(1, archive.Entries.Count);
        int done = 0;

        foreach (var entry in archive.Entries)
        {
            var destPath = Path.GetFullPath(Path.Combine(targetDir, entry.FullName));
            if (!destPath.StartsWith(Path.GetFullPath(targetDir), StringComparison.OrdinalIgnoreCase)) continue;

            if (string.IsNullOrEmpty(entry.Name))
            {
                Directory.CreateDirectory(destPath);
            }
            else
            {
                Directory.CreateDirectory(Path.GetDirectoryName(destPath)!);
                entry.ExtractToFile(destPath, overwrite: true);
            }

            done++;
            if (done % 40 == 0 || done == total)
            {
                SetProgress(0.1 + 0.55 * (done / (double)total), $"Extrayendo archivos ({done}/{total})…");
            }
        }
        Log($"Extraídos {total} elementos correctamente.");

        SetProgress(0.7, "Generando lanzadores y desinstalador…");
        WriteLaunchers(targetDir);
        Log("Lanzadores creados (Launch-OpenPlan3D-Pro.cmd / .vbs / Uninstall-OpenPlan3D-Pro.cmd).");

        if (writeMcp)
        {
            WriteMcpConfig(targetDir);
            Log("Archivo mcp-config.json generado.");
        }

        if (installDeps)
        {
            SetProgress(0.78, "Instalando dependencias Node.js (npm ci)…");
            TryInstallNodeDeps(targetDir);
        }

        SetProgress(0.92, "Creando accesos directos y registro…");
        var launcherCmd = Path.Combine(targetDir, "Launch-OpenPlan3D-Pro.cmd");
        if (desktopSc)
        {
            var desktopLink = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory), $"{AppName}.lnk");
            CreateShortcut(desktopLink, launcherCmd, targetDir, "Editor arquitectónico 2D/3D OpenPlan3D Pro");
            Log("Acceso directo creado en el Escritorio.");
        }
        if (startMenuSc)
        {
            var programsDir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Programs), AppName);
            Directory.CreateDirectory(programsDir);
            CreateShortcut(Path.Combine(programsDir, $"{AppName}.lnk"), launcherCmd, targetDir, "Editor arquitectónico 2D/3D OpenPlan3D Pro");
            CreateShortcut(Path.Combine(programsDir, $"Desinstalar {AppName}.lnk"), Path.Combine(targetDir, "Uninstall-OpenPlan3D-Pro.cmd"), targetDir, "Desinstalar OpenPlan3D Pro");
            Log("Entradas creadas en el Menú Inicio.");
        }

        RegisterUninstallEntry(targetDir);
        Log("Registro de Windows actualizado (HKCU Uninstall).");
        SetProgress(1.0, "¡Instalación completada!");
    }

    private static void WriteLaunchers(string targetDir)
    {
        var launchCmd = """
            @echo off
            title OpenPlan3D Pro
            cd /d "%~dp0"
            where node >nul 2>&1
            if errorlevel 1 (
              echo [ERROR] No se encontro Node.js 24+. Instalalo desde https://nodejs.org/
              pause
              exit /b 1
            )
            if not exist "node_modules" (
              echo Instalando dependencias por primera vez...
              call npm ci
            )
            start "" "http://localhost:5173"
            call npm run dev
            """;
        File.WriteAllText(Path.Combine(targetDir, "Launch-OpenPlan3D-Pro.cmd"), launchCmd, Encoding.UTF8);

        var uninstallCmd = """
            @echo off
            title Desinstalar OpenPlan3D Pro
            echo Se eliminara OpenPlan3D Pro de: %~dp0
            pause
            reg delete "HKCU\Software\Microsoft\Windows\CurrentVersion\Uninstall\OpenPlan3D-Pro" /f >nul 2>&1
            del "%USERPROFILE%\Desktop\OpenPlan3D Pro.lnk" >nul 2>&1
            rmdir /s /q "%APPDATA%\Microsoft\Windows\Start Menu\Programs\OpenPlan3D Pro" >nul 2>&1
            cd /d "%TEMP%"
            rmdir /s /q "%~dp0"
            echo OpenPlan3D Pro desinstalado.
            """;
        File.WriteAllText(Path.Combine(targetDir, "Uninstall-OpenPlan3D-Pro.cmd"), uninstallCmd, Encoding.UTF8);
    }

    private static void WriteMcpConfig(string targetDir)
    {
        var mcpObj = new
        {
            mcpServers = new
            {
                openplan3d_pro = new
                {
                    command = "node",
                    args = new[] { Path.Combine(targetDir, "tooling", "mcp-stdio.mjs") },
                    env = new { OPENPLAN3D_MCP_URL = "http://localhost:5173/agent-bridge/mcp" },
                },
            },
        };
        var json = JsonSerializer.Serialize(mcpObj, new JsonSerializerOptions { WriteIndented = true });
        File.WriteAllText(Path.Combine(targetDir, "mcp-config.json"), json, Encoding.UTF8);
    }

    private void TryInstallNodeDeps(string targetDir)
    {
        try
        {
            var psi = new ProcessStartInfo("cmd.exe", "/c npm ci")
            {
                WorkingDirectory = targetDir,
                RedirectStandardOutput = true,
                RedirectStandardError = true,
                UseShellExecute = false,
                CreateNoWindow = true,
            };
            using var proc = Process.Start(psi);
            if (proc == null)
            {
                Log("AVISO: No se pudo iniciar npm. Ejecuta 'npm ci' manualmente dentro de la carpeta instalada.");
                return;
            }
            proc.OutputDataReceived += (_, ev) => { if (!string.IsNullOrWhiteSpace(ev.Data)) Log(ev.Data); };
            proc.ErrorDataReceived += (_, ev) => { if (!string.IsNullOrWhiteSpace(ev.Data)) Log(ev.Data); };
            proc.BeginOutputReadLine();
            proc.BeginErrorReadLine();
            proc.WaitForExit();
            Log(proc.ExitCode == 0 ? "Dependencias Node.js instaladas." : $"AVISO: npm ci terminó con código {proc.ExitCode}. Puedes ejecutarlo manualmente al abrir la app.");
        }
        catch (Exception ex)
        {
            Log($"AVISO: Node.js/npm no disponible ({ex.Message}). El lanzador lo ejecutará cuando Node 24+ esté instalado.");
        }
    }

    private static void CreateShortcut(string linkPath, string targetPath, string workDir, string description)
    {
        var shellType = Type.GetTypeFromProgID("WScript.Shell");
        if (shellType == null) return;
        dynamic shell = Activator.CreateInstance(shellType)!;
        dynamic shortcut = shell.CreateShortcut(linkPath);
        shortcut.TargetPath = targetPath;
        shortcut.WorkingDirectory = workDir;
        shortcut.Description = description;
        var iconPath = Path.Combine(workDir, "static", "favicon.ico");
        if (File.Exists(iconPath))
        {
            shortcut.IconLocation = $"{iconPath},0";
        }
        shortcut.Save();
    }

    private static void RegisterUninstallEntry(string targetDir)
    {
        using var key = Registry.CurrentUser.CreateSubKey(@"Software\Microsoft\Windows\CurrentVersion\Uninstall\OpenPlan3D-Pro");
        key.SetValue("DisplayName", AppName);
        key.SetValue("DisplayVersion", AppVersion);
        key.SetValue("Publisher", "OpenPlan3D Pro");
        key.SetValue("InstallLocation", targetDir);
        key.SetValue("UninstallString", $"\"{Path.Combine(targetDir, "Uninstall-OpenPlan3D-Pro.cmd")}\"");
        var iconPath = Path.Combine(targetDir, "static", "favicon.ico");
        if (File.Exists(iconPath)) key.SetValue("DisplayIcon", iconPath);
        key.SetValue("NoModify", 1);
        key.SetValue("NoRepair", 1);
    }

    private static void LaunchApp(string targetDir)
    {
        var cmd = Path.Combine(targetDir, "Launch-OpenPlan3D-Pro.cmd");
        if (File.Exists(cmd))
        {
            Process.Start(new ProcessStartInfo(cmd) { UseShellExecute = true, WorkingDirectory = targetDir });
        }
    }

    private void LaunchNow_Click(object sender, RoutedEventArgs e) => LaunchApp(_installedDir);

    private void CopyMcp_Click(object sender, RoutedEventArgs e)
    {
        try
        {
            Clipboard.SetText(McpCmdText.Text);
            Log("Comando MCP copiado.");
        }
        catch { /* clipboard unavailable */ }
    }
}
