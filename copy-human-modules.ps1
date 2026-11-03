$ErrorActionPreference = 'Stop'
$src = 'src\app\superiority-human'
if (-not (Test-Path $src)) { throw "missing source: $src" }

foreach ($award in @('appreciation', 'encouraging')) {
  $classCamel = 'Human' + $award.Substring(0, 1).ToUpper() + $award.Substring(1)
  $dest = "src\app\$award-human"
  if (Test-Path $dest) { throw "destination exists: $dest" }

  Copy-Item -Recurse -Path $src -Destination $dest

  Get-ChildItem $dest -Directory | ForEach-Object {
    $newName = $_.Name -replace 'superiority-human', "$award-human"
    if ($newName -ne $_.Name) { Rename-Item -Path $_.FullName -NewName $newName }
  }

  Get-ChildItem $dest -Recurse -File | ForEach-Object {
    $newName = $_.Name -replace 'superiority-human', "$award-human" -replace 'human-superiority', "$award-human"
    if ($newName -ne $_.Name) {
      Rename-Item -Path $_.FullName -NewName $newName
    }
  }

  $files = Get-ChildItem $dest -Recurse -File -Include *.ts, *.html, *.css, *.json
  foreach ($f in $files) {
    $text = Get-Content -Path $f.FullName -Raw -Encoding UTF8
    $newText = $text `
      -replace 'human-superiority', "$award-human" `
      -replace 'HumanSuperiority', $classCamel `
      -replace 'superiority-human', "$award-human" `
      -replace 'SuperiorityHuman', $classCamel `
      -replace 'SUPERIORITY-HUMAN', ($award.ToUpper() + '-HUMAN')
    if ($newText -ne $text) {
      Set-Content -Path $f.FullName -Value $newText -Encoding UTF8 -NoNewline
      Write-Host "text replaced: $($f.FullName)"
    }
  }
  Write-Host "prepared: $dest"
}
