$ErrorActionPreference = 'Stop'
$Comfy = 'C:\ComfyUI'
$Python = Join-Path $Comfy '.venv\Scripts\python.exe'
$NovaModel = Join-Path $Comfy 'models\checkpoints\novaFurryXL_ilV180A.safetensors'
$LegacyModel = Join-Path $Comfy 'models\unet\Ideogram-4.6-dev-Q4_K_M.gguf'

if (-not (Test-Path $Python)) {
    throw 'ComfyUI is not installed. Run: npm run setup:comfy'
}
if (-not (Test-Path $NovaModel) -and -not (Test-Path $LegacyModel)) {
    throw 'Missing Nova Furry XL weights (models\checkpoints\novaFurryXL_ilV180A.safetensors). Run: npm run setup:comfy'
}

$listener = Get-NetTCPConnection -LocalPort 8188 -State Listen -ErrorAction SilentlyContinue
if ($listener) {
    Write-Host 'ComfyUI is already listening on http://127.0.0.1:8188'
    exit 0
}

Set-Location $Comfy
# Nova Furry XL (SDXL/Illustrious FP16) fits natively on 16 GB VRAM once Qwen4 unloads;
# ComfyUI's default dynamic VRAM mode runs it at full GPU speed without CPU offloading.
$vramArgs = if (Test-Path $NovaModel) { @() } else { @('--lowvram') }
$modeLabel = if (Test-Path $NovaModel) { 'Nova Furry XL default dynamic VRAM' } else { 'legacy Ideogram --lowvram' }
Write-Host "[comfy] starting ComfyUI on http://127.0.0.1:8188 ($modeLabel)"
& $Python main.py --listen 127.0.0.1 --port 8188 @vramArgs --disable-smart-memory --preview-method auto
