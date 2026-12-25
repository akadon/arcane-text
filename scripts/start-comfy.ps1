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
# Text narration now runs hosted (OpenUncensored + Command Code), leaving the full 16 GB GPU
# dedicated to ComfyUI. Keep Nova Furry XL resident in VRAM (--highvram) with safe Ada FP16 tensor-core
# acceleration (--fast fp16_accumulation cublas_ops) for instant warm turns without model reload delays.
if (Test-Path $NovaModel) {
    $vramArgs = @('--highvram', '--fast', 'fp16_accumulation', 'cublas_ops')
    $modeLabel = 'Nova Furry XL dedicated GPU (--highvram + fp16_accumulation/cublas_ops)'
} else {
    $vramArgs = @('--lowvram')
    $modeLabel = 'legacy Ideogram --lowvram'
}
Write-Host "[comfy] starting ComfyUI on http://127.0.0.1:8188 ($modeLabel)"
& $Python main.py --listen 127.0.0.1 --port 8188 @vramArgs --preview-method auto --output-directory "$env:LOCALAPPDATA\ArcaneText\art"
