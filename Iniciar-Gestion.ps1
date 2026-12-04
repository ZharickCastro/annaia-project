param([string]$Recursos, [string]$Direccion = '127.0.0.1', [int]$Puerto = 3000, [switch]$Usb, [switch]$Wifi, [string]$ProyectoAndroid = "$env:USERPROFILE\AndroidStudioProjects\annaIA-android")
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
if ($Wifi) {
    if ($Usb) { throw 'Elige USB o Wi-Fi.' }
    if ($Direccion -eq '127.0.0.1') { throw 'Indica la IPv4 del PC en el Wi-Fi del aula con -Direccion.' }
    $ip = $null
    if (![Net.IPAddress]::TryParse($Direccion, [ref]$ip) -or $ip.AddressFamily -ne 'InterNetwork') { throw 'Direccion Wi-Fi no valida.' }
    if (!$PSBoundParameters.ContainsKey('Puerto')) { $Puerto = 3443 }
$env:ANNA_TLS = Join-Path $env:LOCALAPPDATA 'AnnaIA\certificados'
New-Item -ItemType Directory -Path $env:ANNA_TLS -Force | Out-Null
$openssl = 'C:\Program Files\Git\usr\bin\openssl.exe'
function Certificado([string[]]$Parametros) {
    & $openssl @Parametros
    if ($LASTEXITCODE) { throw 'Error al preparar el certificado.' }
}
Push-Location $env:ANNA_TLS
try {
    if (!(Test-Path aula.crt)) {
        Certificado @('req','-x509','-newkey','rsa:3072','-noenc','-days','3650','-subj','/CN=AnnaIA Aula','-addext','basicConstraints=critical,CA:TRUE','-addext','keyUsage=critical,keyCertSign,cRLSign','-keyout','aula.key','-out','aula.crt')
    }
    if (!(Test-Path servidor.crt) -or (Get-Content direccion.txt -ErrorAction SilentlyContinue) -ne $Direccion) {
        Certificado @('req','-new','-newkey','rsa:2048','-noenc','-subj','/CN=AnnaIA','-keyout','servidor.key','-out','servidor.csr')
        @("subjectAltName=IP:$Direccion,IP:127.0.0.1,IP:10.0.2.2","extendedKeyUsage=serverAuth","basicConstraints=CA:FALSE") | Set-Content servidor.ext -Encoding ascii
        Certificado @('x509','-req','-in','servidor.csr','-CA','aula.crt','-CAkey','aula.key','-CAcreateserial','-days','365','-extfile','servidor.ext','-out','servidor.crt')
        Set-Content direccion.txt $Direccion
    }
    $recurso = Join-Path $ProyectoAndroid 'app\src\main\res\raw'
    New-Item -ItemType Directory -Force $recurso | Out-Null
    Copy-Item aula.crt (Join-Path $recurso 'aula.crt') -Force
    } finally { Pop-Location }
} elseif ($Direccion -ne '127.0.0.1') { throw 'Para acceso por la red local utiliza -Wifi con HTTPS.' }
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
    $protocolo = if ($Wifi) { 'https' } else { 'http' }
    Write-Host "Anna IA Aula en ${protocolo}://${Direccion}:$Puerto/api/v1/escuelas"
    node server.js
    if ($LASTEXITCODE) { throw 'No se pudo ejecutar el servidor.' }
} finally {
    foreach ($proceso in $procesos) { if (!$proceso.HasExited) { $proceso.Kill() } }
}
