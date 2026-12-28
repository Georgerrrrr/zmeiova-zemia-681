# Минава през инсталатора с мишка и клавиатура и снима всеки екран.
$ErrorActionPreference = 'Stop'; $script:bad = 0
Add-Type -AssemblyName System.Windows.Forms, System.Drawing, UIAutomationClient, UIAutomationTypes
Add-Type 'using System; using System.Text; using System.Runtime.InteropServices; public class W { [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h); [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern IntPtr SendMessage(IntPtr h, int m, IntPtr w, string l); [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern IntPtr SendMessage(IntPtr h, int m, IntPtr w, StringBuilder l); [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr h, int m, IntPtr w, IntPtr l); }'
New-Item -ItemType Directory -Force dist/vid | Out-Null
$A = [Windows.Automation.AutomationElement]; $all = [Windows.Automation.Condition]::TrueCondition
function Check($ok, $t) { if ($ok) { Write-Host "OK $t" } else { Write-Host "НЕ МИНА: $t"; $script:bad++ } }
function Until($f, $t, $s = 40) { for ($i = 0; $i -lt $s * 5; $i++) { $r = & $f; if ($r) { return $r }; Start-Sleep -Milliseconds 200 }; Shot "greshka"; throw "НЕ МИНА навреме: $t" }
function Shot($n) { $b = [Windows.Forms.Screen]::PrimaryScreen.Bounds; $m = New-Object Drawing.Bitmap $b.Width, $b.Height; $g = [Drawing.Graphics]::FromImage($m); $g.CopyFromScreen(0, 0, 0, 0, $m.Size); $m.Save((Join-Path $PWD "dist/vid/$n.png"))
  # и в дневника, изрязано около средата
  $w = [Math]::Min(720, $b.Width); $h = [Math]::Min(560, $b.Height); $k = $m.Clone((New-Object Drawing.Rectangle ([int](($b.Width - $w) / 2)), ([int](($b.Height - $h) / 2)), $w, $h), $m.PixelFormat); $o = New-Object IO.MemoryStream; $k.Save($o, [Drawing.Imaging.ImageFormat]::Png); $t = [Convert]::ToBase64String($o.ToArray()); for ($i = 0; $i -lt $t.Length; $i += 8000) { Write-Host "SNIMKA $n $($t.Substring($i, [Math]::Min(8000, $t.Length - $i)))" } }
function Win($p) { $p.Refresh(); foreach ($w in $A::RootElement.FindAll('Children', $all)) { if ($w.Current.ProcessId -eq $p.Id -and $w.Current.ClassName -eq '#32770') { return $w } } }
function Kids($w) { $w.FindAll('Descendants', $all) }
function Named($p, $re) { $w = Win $p; if ($w) { foreach ($k in Kids $w) { if ($k.Current.Name -match $re -and -not $k.Current.IsOffscreen) { return $k } } } }
function Click($k) { [W]::PostMessage([IntPtr]$k.Current.NativeWindowHandle, 0xF5, [IntPtr]::Zero, [IntPtr]::Zero) | Out-Null }
function Setup($v) { (Get-ChildItem "dist/$v/*-instalator.exe").FullName }
function Lnk { Test-Path "$([Environment]::GetFolderPath('Desktop'))\681*.lnk" }
$reg = { (Get-ChildItem HKCU:\Software | Get-ItemProperty -ErrorAction Ignore | Where-Object InstallLocation -match 'ZemiaNaZmeiove').InstallLocation }

# 1. Нова инсталация в избрана папка с кирилица, без икона
New-Item -ItemType Directory 'C:\Игри' | Out-Null; Set-Content 'C:\Игри\чуждо.txt' 'x'
$p = Start-Process (Setup '0.3.98') -PassThru; $b = Until { Named $p '^Инсталирай$' } 'първи екран'; Start-Sleep 1; Shot '1-parvi'
$w = Win $p; foreach ($k in Kids $w) { $c = $k.Current; $r = $c.BoundingRectangle; Write-Host "  $($c.ClassName) '$($c.Name)' $($r.X),$($r.Y) $($r.Width)x$($r.Height) скрит=$($c.IsOffscreen)" }
$e = Kids $w | Where-Object { $_.Current.ClassName -eq 'Edit' } | Select-Object -First 1
Click (Named $p '^Промени'); Start-Sleep 2; Shot '2-papka'; [Windows.Forms.SendKeys]::SendWait('{ESC}'); Start-Sleep 1
[W]::SendMessage([IntPtr]$e.Current.NativeWindowHandle, 0xC, [IntPtr]::Zero, 'C:\Игри') | Out-Null
Click (Named $p 'Икона на работния'); Start-Sleep -Milliseconds 400; Shot '3-izbrano'; Click (Named $p '^Инсталирай$')
Start-Sleep -Milliseconds 900; Shot '4-napredak'; $null = Until { Named $p '^Играй$' } 'последен екран' 90; Start-Sleep 1; Shot '5-gotovo'
$dir = Get-ChildItem 'C:\Игри' -Directory | Select-Object -First 1; Write-Host "папка: $($dir.FullName)"
Check (Test-Path "$($dir.FullName)\ZemiaNaZmeiove.exe") 'играта е в своя подпапка в избраната'; Check (-not (Lnk)) 'без икона, както е избрано'; Check ((& $reg) -eq $dir.FullName) "папката е запомнена: $(& $reg)"
$w = Win $p; [W]::PostMessage([IntPtr]$w.Current.NativeWindowHandle, 0x10, [IntPtr]::Zero, [IntPtr]::Zero) | Out-Null; Check ($p.WaitForExit(8000)) 'затваря се с X'

# 2. Обновяване от лаунчера: същата папка, без въпроси, играта тръгва сама
$t = Get-Date; $p = Start-Process (Setup '0.3.99') -ArgumentList '--updated', '--force-run' -PassThru; Start-Sleep 1; Shot '6-obnoviavane'; Check ($p.WaitForExit(60000)) 'обновяването свършва само'
Check ((& $reg) -eq $dir.FullName) 'остава в избраната папка'; Check (-not (Lnk)) 'още е без икона'

# 3. Преместване от лаунчера, с /D
$to = 'C:\Нова папка\' + $dir.Name; New-Item -ItemType Directory 'C:\Данни на играч' | Out-Null; Copy-Item (Setup '0.3.99') 'C:\Данни на играч\setup.exe'
node --input-type=module -e "import { runSetup } from './desktop/place.js'; await runSetup(process.argv[1], process.argv[2]);" 'C:\Данни на играч\setup.exe' $to
$null = Until { -not (Get-Process setup -ErrorAction Ignore) } 'преместването' 60; Check $true 'преместването свършва'
Check (Test-Path "$to\ZemiaNaZmeiove.exe") 'играта е на новото място'; Check ((& $reg) -eq $to) "новата папка е запомнена: $(& $reg)"; Check (-not (Test-Path "$($dir.FullName)\ZemiaNaZmeiove.exe")) 'старата папка е празна'

# 4. Премахване: чуждите файлове до играта остават
$u = Get-ChildItem "$to\Uninstall*.exe" | Select-Object -First 1; Start-Process $u.FullName -ArgumentList '/S' -Wait; Start-Sleep 6; Check (-not (Test-Path "$to\ZemiaNaZmeiove.exe")) 'премахва се'; Check (Test-Path 'C:\Игри\чуждо.txt') 'чуждите файлове са цели'
# 5. Обикновената тиха инсталация (проверките в windows.yml)
Start-Process (Setup '0.3.98') -ArgumentList '/S' -Wait; Start-Sleep 2; Check (Get-ChildItem "$env:LOCALAPPDATA\Programs\*\ZemiaNaZmeiove.exe") 'тихо: на обичайното място'; Check (Lnk) 'тихо: с икона'
if ($script:bad) { exit 1 }; exit 0
