$ErrorActionPreference = 'Stop'
$files = Get-ChildItem 'src\app\appreciation-human','src\app\encouraging-human' -Recurse -File -Include *.ts
foreach ($f in $files) {
  $text = Get-Content -Path $f.FullName -Raw -Encoding UTF8
  $newText = $text -replace "'HumanAppreciation'", "'superiorityHuman'" -replace "'HumanEncouraging'", "'superiorityHuman'"
  if ($newText -ne $text) {
    Set-Content -Path $f.FullName -Value $newText -Encoding UTF8 -NoNewline
    Write-Host "fixed form keys: $($f.FullName)"
  }
}
