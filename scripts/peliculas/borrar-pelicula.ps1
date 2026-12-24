# ── Borrar una película de R2 y de «Nuestras películas» ─────────────────────
#
#   borrar-pelicula.cmd                → lista las que hay y pregunta cuál borrar
#   borrar-pelicula.cmd mi-pelicula    → la borra (pide confirmación)
#
# Los 10 GB gratis de R2 dan para dos o tres películas a la vez: al terminar de
# verla, se borra y queda sitio para la siguiente.

param([Parameter(Position = 0)][string]$Id)

$ErrorActionPreference = "Continue"   # Ver el porqué en subir-pelicula.ps1.
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

$rutaConfig = Join-Path $env:APPDATA "CanalCasa\peliculas.json"
if (-not (Test-Path $rutaConfig)) { Write-Host "Todavía no has subido ninguna película (falta $rutaConfig)." -ForegroundColor Red; exit 1 }
$config = Get-Content $rutaConfig -Raw -Encoding UTF8 | ConvertFrom-Json
$nube = "$($config.Remoto):$($config.Cubo)/peliculas"
$rutaCatalogo = "$nube/catalogo.json"

# Vacía SOLO si el catálogo no existe. Si no se pudo leer, se para aquí: al
# final se escribe encima, y sobre una lista vacía se irían todas las demás.
function NoSePudoLeer { Write-Host "No pude leer la lista de películas de la nube (¿internet?). No se tocó nada." -ForegroundColor Red; exit 1 }
$archivos = @(& rclone lsf $nube --files-only --s3-no-check-bucket 2>$null)
if ($LASTEXITCODE -ne 0) { NoSePudoLeer }
$lista = @()
if ($archivos -contains "catalogo.json") {
    $actual = & rclone cat $rutaCatalogo --s3-no-check-bucket 2>$null | Out-String
    if ($LASTEXITCODE -ne 0) { NoSePudoLeer }
    try { $lista = @((ConvertFrom-Json $actual -ErrorAction Stop).peliculas | Where-Object { $_ }) } catch { NoSePudoLeer }
}

if (-not $Id) {
    Write-Host "`nPelículas subidas:" -ForegroundColor Cyan
    if ($lista.Count -eq 0) { Write-Host "   (ninguna)" }
    foreach ($p in $lista) { Write-Host ("   {0,-30} {1}" -f $p.id, $p.titulo) }
    $tamano = & rclone size $nube --s3-no-check-bucket 2>$null | Out-String
    Write-Host "`n$tamano"
    if ($lista.Count -eq 0) { exit 0 }
    # Con doble clic no hay a quién pasarle un nombre: se pregunta aquí.
    $Id = (Read-Host "Escribe el nombre (primera columna) de la que quieres borrar, o Enter para no borrar nada").Trim()
    if (-not $Id) { Write-Host "No se borró nada."; exit 0 }
}

$pelicula = @($lista | Where-Object { $_.id -eq $Id })[0]
$nombre = $Id; if ($pelicula) { $nombre = $pelicula.titulo }
# Las que sube el panel viven en una carpeta con otro nombre: lo dice su dirección.
$carpeta = $Id; if ($pelicula -and $pelicula.url -match "/peliculas/([^/]+)/[^/]+$") { $carpeta = $Matches[1] }
$carpetas = @(& rclone lsf $nube --dirs-only --s3-no-check-bucket 2>$null | ForEach-Object { $_.TrimEnd("/") })
if (-not $pelicula -and $carpetas -notcontains $carpeta) { Write-Host "No hay ninguna película que se llame «$Id». No se borró nada." -ForegroundColor Yellow; exit 1 }
$respuesta = Read-Host "¿Borrar «$nombre» de R2? Se deja de poder ver en todos los aparatos. (s/n)"
if ($respuesta -notmatch "^[sS]") { Write-Host "No se borró nada."; exit 0 }

& rclone purge "$nube/$carpeta" --s3-no-check-bucket
if ($LASTEXITCODE -ne 0) { Write-Host "No se pudo borrar la carpeta (¿ya no estaba?)." -ForegroundColor Yellow }

$resto = @($lista | Where-Object { $_ -and $_.id -ne $Id })
$temporal = Join-Path $env:TEMP "canalcasa-catalogo.json"
$json = ConvertTo-Json -Depth 6 -InputObject ([pscustomobject]@{ version = 1; peliculas = $resto })
[System.IO.File]::WriteAllText($temporal, $json, (New-Object System.Text.UTF8Encoding($false)))
& rclone copyto $temporal $rutaCatalogo --s3-no-check-bucket --header-upload "Content-Type: application/json; charset=utf-8" --header-upload "Cache-Control: no-cache"
if ($LASTEXITCODE -ne 0) { Write-Host "Se borró la película pero no se pudo actualizar el catálogo." -ForegroundColor Red; exit 1 }
Write-Host "✔ Borrada." -ForegroundColor Green
