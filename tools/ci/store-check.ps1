# Инсталира копие на пакета с временен подпис (истинския слага магазинът) и го пуска като приложение от Store.
$ErrorActionPreference = 'Stop'
$pkg = (Get-ChildItem dist/store/*.msix)[0].FullName; $copy = Join-Path $env:RUNNER_TEMP 'proba.msix'; Copy-Item $pkg $copy
$bin = Get-ChildItem 'C:\Program Files (x86)\Windows Kits\10\bin\10.*\x64\signtool.exe' | Sort-Object FullName | Select-Object -Last 1
$cert = New-SelfSignedCertificate -Type Custom -Subject 'CN=7231C25C-1435-482A-BF2E-81F467482C81' -KeyUsage DigitalSignature -FriendlyName proba -CertStoreLocation Cert:\CurrentUser\My -TextExtension @('2.5.29.37={text}1.3.6.1.5.5.7.3.3', '2.5.29.19={text}')
$cer = Join-Path $env:RUNNER_TEMP 'proba.cer'; Export-Certificate -Cert $cert -FilePath $cer | Out-Null; Import-Certificate -FilePath $cer -CertStoreLocation Cert:\LocalMachine\TrustedPeople | Out-Null; Import-Certificate -FilePath $cer -CertStoreLocation Cert:\LocalMachine\Root | Out-Null
& $bin.FullName sign /fd SHA256 /sha1 $cert.Thumbprint $copy; if ($LASTEXITCODE) { throw 'подписът не стана' }
Import-Module Appx -UseWindowsPowerShell -WarningAction SilentlyContinue
Add-AppxPackage -Path $copy
$p = Get-AppxPackage RAYNINO.681LandofDragons; if (-not $p) { throw 'пакетът не се инсталира' }
Write-Host "инсталиран: $($p.PackageFullName)"; if ($p.PackageFamilyName -ne 'RAYNINO.681LandofDragons_ds4669e9vdpcm') { throw "друго семейство: $($p.PackageFamilyName)" }
# пускане с аргументи през самия Windows, както от менюто Старт
Add-Type @'
using System; using System.Runtime.InteropServices;
[ComImport, Guid("2e941141-7f97-4756-ba1d-9decde894a3d"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface IAAM { int ActivateApplication([MarshalAs(UnmanagedType.LPWStr)] string id, [MarshalAs(UnmanagedType.LPWStr)] string args, int opt, out uint pid); }
[ComImport, Guid("45BA127D-10A8-46EA-8AB7-56EA9078943C")] class AAM { }
public static class Pusni { public static uint Go(string id, string a) { uint p; int r = ((IAAM)new AAM()).ActivateApplication(id, a, 0, out p); if (r != 0) Marshal.ThrowExceptionForHR(r); return p; } }
'@
$id = [Pusni]::Go("$($p.PackageFamilyName)!LandOfDragons", '--remote-debugging-port=9333 --enable-unsafe-swiftshader'); Write-Host "тръгна: $id"
node tools/ci/store-check.mjs "$env:LOCALAPPDATA\Packages\$($p.PackageFamilyName)"; $code = $LASTEXITCODE
Get-Process ZemiaNaZmeiove -ErrorAction SilentlyContinue | Stop-Process -Force
if ($code) { exit $code }
# Без интернет: Microsoft отказва приложения, които тогава падат или мълчат. Играта сам трябва да върви.
$exe = Join-Path $p.InstallLocation 'app\ZemiaNaZmeiove.exe'; if (-not (Test-Path $exe)) { throw "няма $exe" }
New-NetFirewallRule -DisplayName proba-bez-net -Direction Outbound -Action Block -Program $exe -RemoteAddress Internet | Out-Null; Start-Sleep 2
$id = [Pusni]::Go("$($p.PackageFamilyName)!LandOfDragons", '--remote-debugging-port=9333 --enable-unsafe-swiftshader'); Write-Host "без интернет: $id"
node tools/ci/store-check.mjs "$env:LOCALAPPDATA\Packages\$($p.PackageFamilyName)" offline; $code = $LASTEXITCODE
Get-Process ZemiaNaZmeiove -ErrorAction SilentlyContinue | Stop-Process -Force; Remove-NetFirewallRule -DisplayName proba-bez-net
if ($code) { exit $code }
Get-AppxPackage RAYNINO.681LandofDragons | Remove-AppxPackage; Write-Host 'маха се чисто'
