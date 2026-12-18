<#
.SYNOPSIS
  Demarre ReactZayado en local avec Docker Desktop (Windows).

.DESCRIPTION
  - cree infrastructure_securite\docker\.env s'il n'existe pas (secret JWT aleatoire, taches de fond coupees) ;
  - verifie que les ports de l'application, de l'API et de la boite e-mails sont REELLEMENT utilisables sur ce PC
    (Windows / Hyper-V reserve des plages de ports : erreur "socket interdit par ses autorisations")
    et en choisit d'autres si besoin, enregistres dans le .env (PORT_APP, PORT_ADMIN, PORT_ENTREPRISE, PORT_API, PORT_MAIL) ;
  - importe l'export Hostinger au premier demarrage s'il est present ;
  - lance la pile, attend que l'application reponde, puis l'ouvre dans le navigateur.

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File infrastructure_securite\docker\demarrer-local.ps1
  powershell -ExecutionPolicy Bypass -File infrastructure_securite\docker\demarrer-local.ps1 -Reconstruire
  powershell -ExecutionPolicy Bypass -File infrastructure_securite\docker\demarrer-local.ps1 -SansImport
#>
param(
  [switch]$Reconstruire,   # reconstruire les images (apres une modification du code frontend ou des dependances)
  [switch]$SansImport      # ne pas monter l'export SQL (base vide)
)

$ErrorActionPreference = 'Stop'
$dossierDocker = $PSScriptRoot
$racine = (Resolve-Path (Join-Path $dossierDocker '..\..')).Path
Set-Location $racine

$envFichier = Join-Path $dossierDocker '.env'
$dump = Join-Path $racine 'bases_de_donnees\schemas\archives\u143413726_zayado_ai.sql'
$utf8SansBom = New-Object System.Text.UTF8Encoding($false)

function Lire-Env {
  if (Test-Path $envFichier) { return [System.IO.File]::ReadAllLines($envFichier, $utf8SansBom) }
  return @()
}

function Lire-Valeur([string]$cle, [string]$defaut) {
  foreach ($ligne in (Lire-Env)) {
    if ($ligne -match "^\s*$cle\s*=\s*(.*)$") {
      $v = $Matches[1].Trim()
      if ($v -ne '') { return $v }
    }
  }
  return $defaut
}

function Ecrire-Valeur([string]$cle, [string]$valeur) {
  $lignes = New-Object System.Collections.Generic.List[string]
  $trouve = $false
  foreach ($ligne in (Lire-Env)) {
    if ($ligne -match "^\s*$cle\s*=") {
      if (-not $trouve) { $lignes.Add("$cle=$valeur"); $trouve = $true }
      # doublons de la meme cle supprimes : une seule valeur fait foi
    } else { $lignes.Add($ligne) }
  }
  if (-not $trouve) { $lignes.Add("$cle=$valeur") }
  [System.IO.File]::WriteAllLines($envFichier, $lignes, $utf8SansBom)
}

function Test-Port([int]$port) {
  # Ouvre reellement le port en local : detecte a la fois les ports occupes et les plages reservees par Windows.
  try {
    $ecoute = New-Object System.Net.Sockets.TcpListener([System.Net.IPAddress]::Loopback, $port)
    $ecoute.Start(); $ecoute.Stop()
    return $true
  } catch { return $false }
}

function Choisir-Port([string]$cle, [int[]]$candidats) {
  $actuel = [int](Lire-Valeur $cle ([string]$candidats[0]))
  foreach ($p in (@($actuel) + $candidats | Select-Object -Unique)) {
    if (Test-Port $p) {
      if ($p -ne $actuel) { Write-Host "Port $actuel indisponible sur ce PC : $cle=$p" -ForegroundColor Yellow }
      Ecrire-Valeur $cle $p
      return $p
    }
  }
  throw "Aucun port libre parmi $($candidats -join ', ') pour $cle. Voir : netsh interface ipv4 show excludedportrange protocol=tcp"
}

# 1. Fichier .env (jamais versionne)
if (-not (Test-Path $envFichier)) {
  $secret = [guid]::NewGuid().ToString('N') + [guid]::NewGuid().ToString('N')
  [System.IO.File]::WriteAllLines($envFichier, @('ENV=dev', 'REQUIRE_AUTH=1', "JWT_SECRET=$secret", 'TACHES_DE_FOND_LOCALES=0'), $utf8SansBom)
  Write-Host "Fichier .env cree : $envFichier" -ForegroundColor Green
}

# 2. Fichiers Compose
$compose = @('-f', 'infrastructure_securite/docker/compose.dev.yml')
if (-not $SansImport -and (Test-Path $dump)) {
  $compose += @('-f', 'infrastructure_securite/docker/compose.dump-local.yml')
}

# 3. Liberer nos propres ports avant de les tester (conteneurs d'un lancement precedent)
$ErrorActionPreference = 'Continue'   # docker ecrit sa progression sur stderr : ne pas en faire une erreur
docker compose @compose stop zayado-frontend zayado-admin zayado-entreprise zayado-marketplace zayado-api mailpit *> $null
$ErrorActionPreference = 'Stop'

# 4. Ports reellement utilisables
$portApp = Choisir-Port 'PORT_APP' @(8090, 8180, 5080, 3080, 9080, 18080, 28080)
$portApi = Choisir-Port 'PORT_API' @(8001, 8011, 18001, 28001)
$portMail = Choisir-Port 'PORT_MAIL' @(8025, 8125, 18025, 28025)
$portAdmin = Choisir-Port 'PORT_ADMIN' @(8091, 8081, 8191, 18091)
$portEntreprise = Choisir-Port 'PORT_ENTREPRISE' @(8092, 8082, 8192, 18092)
$portMarketplace = Choisir-Port 'PORT_MARKETPLACE' @(8093, 8083, 8193, 18093)
# Base : 3306 peut etre reserve par Windows (Hyper-V/WSL) ou pris par un MySQL installe sur le PC
$portDb = Choisir-Port 'PORT_DB' @(3306, 3307, 13306, 23306, 33306)

# 5. Demarrage
$args_up = @('up', '-d')
if ($Reconstruire) { $args_up += '--build' }
docker compose @compose @args_up
if ($LASTEXITCODE -ne 0) { throw "docker compose up a echoue (code $LASTEXITCODE)." }

# 6. Attente de l'application
$url = "http://localhost:$portApp"
Write-Host "Attente de $url ..."
$pret = $false
for ($i = 0; $i -lt 60; $i++) {
  try {
    $r = Invoke-WebRequest -Uri $url -UseBasicParsing -TimeoutSec 3
    if ($r.StatusCode -eq 200) { $pret = $true; break }
  } catch { }
  Start-Sleep -Seconds 2
}
if ($pret) {
  Write-Host ""
  Write-Host "Application : $url" -ForegroundColor Green
  Write-Host "Admin       : http://localhost:$portAdmin  (nouvelle application d'administration ; l'ancienne reste sur $url/admin)" -ForegroundColor Green
  Write-Host "Entreprise  : http://localhost:$portEntreprise  (nouvelle application Entreprise & Pro ; l'ancienne reste sur $url/entreprise)" -ForegroundColor Green
  Write-Host "Marketplace : http://localhost:$portMarketplace  (vitrine Martfury : catalogue, panier, commande ; paiement simule sans cle Mollie/Stripe)" -ForegroundColor Green
  Write-Host "API         : http://localhost:$portApi/api/" -ForegroundColor Green
  Write-Host "E-mails     : http://localhost:$portMail  (tous les e-mails envoyes par l'application, rien ne part a l'exterieur)" -ForegroundColor Green
  Write-Host "Base        : 127.0.0.1:$portDb  (zayado / zayado-dev)"
  Start-Process $url
} else {
  Write-Host "L'application ne repond pas encore. Etat des conteneurs :" -ForegroundColor Yellow
  docker compose @compose ps -a
  docker compose @compose logs --tail=30 zayado-frontend
}
