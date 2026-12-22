$ErrorActionPreference = 'Stop'
$project = $PSScriptRoot
while ($true) {
    try {
        $response = Invoke-RestMethod -Uri 'http://127.0.0.1:8787/room' -Method Post -ContentType 'application/json' -Body '{"action":"LIST"}' -TimeoutSec 3
        if ($null -ne $response.rooms) { Start-Sleep -Seconds 10; continue }
    } catch { }
    try {
        $node = Get-Command node.exe -ErrorAction SilentlyContinue | Select-Object -First 1 -ExpandProperty Source
        if (-not $node) {
            $runtime = Get-AppxPackage -Name 'OpenAI.CodexPrimaryRuntime*' | Sort-Object Version -Descending | Select-Object -First 1
            if ($runtime) { $node = Join-Path $runtime.InstallLocation 'dependencies\node\bin\node.exe' }
        }
        if (-not $node -or -not (Test-Path -LiteralPath $node)) { throw 'Node.js unavailable' }
        $env:PORT = '8787'
        $env:ROOM_HOST = '127.0.0.1'
        & $node (Join-Path $project 'server.cjs')
    } catch { }
    Start-Sleep -Seconds 5
}
