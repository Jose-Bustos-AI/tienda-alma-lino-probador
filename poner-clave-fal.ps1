Set-Location -LiteralPath $PSScriptRoot
Write-Host ""
Write-Host "PEGA AQUI LA CLAVE DE FAL (Ctrl+V o clic derecho) Y PULSA ENTER." -ForegroundColor Yellow
Write-Host "No se vera nada al pegarla: es normal." -ForegroundColor Yellow
$segura = Read-Host -AsSecureString "Clave de fal"
$texto = [Runtime.InteropServices.Marshal]::PtrToStringBSTR([Runtime.InteropServices.Marshal]::SecureStringToBSTR($segura))
if (-not $texto) { Write-Host "No has pegado nada. Vuelve a ejecutarlo." -ForegroundColor Red; exit 1 }
$texto.Trim() | npx vercel env add FAL_KEY production --sensitive --force
$texto = $null
Write-Host ""
Write-Host "Publicando la tienda con la clave..." -ForegroundColor Yellow
npx vercel deploy --prod --yes | Out-Null
Write-Host "LISTO. Ya puedes cerrar esta pestana y avisar en el chat." -ForegroundColor Green
