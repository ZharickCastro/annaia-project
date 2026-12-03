param([string]$Recursos, [string]$Direccion = '127.0.0.1', [int]$Puerto = 3000, [switch]$Usb)
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
if (!$Recursos) {
    $Recursos = $PSScriptRoot
    if (!(Test-Path (Join-Path $Recursos 'kiwix-tools/kiwix-serve.exe'))) {
        $Recursos = Join-Path $env:USERPROFILE 'Downloads/annaia-project'
    }
}
function Disponible([int]$Numero) {
    $cliente = New-Object Net.Sockets.TcpClient
    try { $cliente.Connect('127.0.0.1',$Numero); return $true }
    catch { return $false } finally { $cliente.Dispose() }
}
if (Disponible $Puerto) { throw "El puerto $Puerto ya esta en uso." }
if ($Usb) {
    $adb = Join-Path $env:LOCALAPPDATA 'Android/Sdk/platform-tools/adb.exe'
    if (!(Test-Path $adb)) { throw 'No se encontro adb en el SDK de Android.' }
    & $adb reverse tcp:3000 "tcp:$Puerto"
    if ($LASTEXITCODE) { throw 'Conecta un telefono con depuracion USB y autoriza el PC.' }
}
$procesos = @()
try {
    if (!(Disponible 8080)) {
        $kiwix = Join-Path $Recursos 'kiwix-tools/kiwix-serve.exe'
        $libro = Join-Path $Recursos 'wikipedia_es_all_nopic_2026-08.zim'
        if ((Test-Path $kiwix) -and (Test-Path $libro)) {
            $procesos += Start-Process $kiwix -WorkingDirectory $Recursos -ArgumentList @('-i','127.0.0.1','-p','8080',(Split-Path -Leaf $libro)) -WindowStyle Hidden -PassThru
        } else { Write-Warning 'Falta Kiwix o la biblioteca ZIM. Puedes usar los modulos de gestion.' }
    }
    if (!(Disponible 11434)) {
        if (Get-Command ollama -ErrorAction SilentlyContinue) {
            $procesos += Start-Process ollama -ArgumentList serve -WindowStyle Hidden -PassThru
        } else { Write-Warning 'Falta Ollama para generar respuestas de Anna.' }
    }
    $env:HOST = $Direccion
    $env:PORT = "$Puerto"
    Write-Host "Anna IA Aula en http://${Direccion}:$Puerto/api/v1/escuelas"
    node server.js
    if ($LASTEXITCODE) { throw 'No se pudo ejecutar el servidor.' }
} finally {
    foreach ($proceso in $procesos) { if (!$proceso.HasExited) { $proceso.Kill() } }
}
