# Browser-Tests so langsam wie bei GitHub: zwei Kerne, Grafik ohne Grafikkarte. Vor jedem Hochladen fuer neue und geaenderte Tests:
#   npm run build; powershell -File tools/e2e-langsam.ps1 places passers
# Rot, wenn ein Test scheitert oder mehr als die Haelfte der Zeit braucht, die er bei GitHub haben darf (240 s, siehe playwright.config.ts).
param([Parameter(Mandatory, ValueFromRemainingArguments)][string[]]$tests)
Set-Location "$PSScriptRoot/.."
$env:PW_CHANNEL = 'chrome'; $env:CI = '1'; $out = [IO.Path]::GetTempFileName()
$p = Start-Process node -ArgumentList (@('node_modules/@playwright/test/cli.js', 'test') + $tests + @('--workers=1', '--retries=0', '--trace', 'off', '--reporter=json')) -PassThru -NoNewWindow -RedirectStandardOutput $out
$null = $p.Handle
# der Browser startet immer neue Prozesse, darum immer wieder alle, die zu diesem Lauf gehoeren
while (-not $p.HasExited) {
  $all = Get-CimInstance Win32_Process; $ids = @($p.Id)
  do { $n = $ids.Count; $ids = @($ids + ($all | Where-Object { $ids -contains $_.ParentProcessId }).ProcessId | Select-Object -Unique) } while ($ids.Count -gt $n)
  foreach ($i in $ids) { try { (Get-Process -Id $i -ErrorAction Stop).ProcessorAffinity = 0x3 } catch { } }
  Start-Sleep -Milliseconds 400
}
node -e "const j=JSON.parse(require('fs').readFileSync(process.argv[1],'utf8'));let bad=0,n=0;const walk=(s)=>{(s.suites||[]).forEach(walk);for(const sp of s.specs||[])for(const t of sp.tests){const r=t.results.at(-1);if(!r||r.status==='skipped')continue;n++;const s=Math.round(r.duration/1000),no=r.status!=='passed'?'ROT':s>120?'ZU LANG':'ok';if(no!=='ok')bad++;console.log(no.padEnd(8),String(s).padStart(4)+' s',sp.title);if(r.error)console.log(((r.error.message||'')+' '+(r.error.snippet||'')).replace(/\x1b\[[0-9;]*m/g,'').slice(0,900))}};walk(j);(j.errors||[]).forEach((e)=>{bad++;console.log(e.message)});console.log(n+' Tests, '+bad+' nicht in Ordnung');process.exit(bad||!n?1:0)" $out
$code = $LASTEXITCODE; Remove-Item $out; exit $code
