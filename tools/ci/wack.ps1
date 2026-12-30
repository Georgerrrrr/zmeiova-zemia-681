# Официалната проверка на Microsoft върху подписаното пробно копие от store-check.ps1.
$kit = 'C:\Program Files (x86)\Windows Kits\10\App Certification Kit\appcert.exe'; if (-not (Test-Path $kit)) { Write-Host '::notice::WACK няма на тази машина'; exit 0 }
New-Item -ItemType Directory -Force dist/ci | Out-Null; $out = Join-Path (Resolve-Path dist/ci) 'wack.xml'
& $kit reset; & $kit test -appxpackagepath (Join-Path $env:RUNNER_TEMP 'proba.msix') -reportoutputpath $out
if (-not (Test-Path $out)) { throw 'WACK не даде доклад' }
[xml]$r = Get-Content $out; Write-Host "ОБЩО: $($r.REPORT.OVERALL_RESULT)"
foreach ($t in $r.SelectNodes('//TEST')) { $v = $t.RESULT.InnerText; if ($v -ne 'PASS') { Write-Host "$v | $($t.NAME) | $($t.MESSAGES.MESSAGE.TEXT -join ' ; ')" } }
if ($r.REPORT.OVERALL_RESULT -eq 'FAIL') { exit 1 }
