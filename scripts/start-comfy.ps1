$ErrorActionPreference = 'Stop'
$Comfy = 'C:\ComfyUI'
$Python = Join-Path $Comfy '.venv\Scripts\python.exe'
$required = @(
    'models\unet\Ideogram-4.6-dev-Q4_K_M.gguf',
    'models\text_encoders\qwen3vl_8b_int8_convrot.safetensors',
    'models\vae\flux2-vae.safetensors'
)

if (-not (Test-Path $Python)) {
    throw 'ComfyUI is not installed. Run: npm run setup:comfy'
}
foreach ($file in $required) {
    if (-not (Test-Path (Join-Path $Comfy $file))) {
        throw "Missing $file. Run: npm run setup:comfy"
    }
}

$listener = Get-NetTCPConnection -LocalPort 8188 -State Listen -ErrorAction SilentlyContinue
if ($listener) {
    Write-Host 'ComfyUI is already listening on http://127.0.0.1:8188'
    exit 0
}

Set-Location $Comfy
& $Python main.py --listen 127.0.0.1 --port 8188 --lowvram --disable-smart-memory
