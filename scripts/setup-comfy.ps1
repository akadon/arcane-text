$ErrorActionPreference = 'Stop'
$Comfy = 'C:\ComfyUI'
$Venv = Join-Path $Comfy '.venv'
$Python = Join-Path $Venv 'Scripts\python.exe'

if (-not (Test-Path (Join-Path $Comfy 'main.py'))) {
    Write-Host '[setup] cloning ComfyUI'
    git clone https://github.com/comfyanonymous/ComfyUI.git $Comfy
}
if (-not (Test-Path $Python)) {
    Write-Host '[setup] creating venv'
    python -m venv $Venv
}
Write-Host '[setup] upgrading pip'
& $Python -m pip install --upgrade pip wheel

Write-Host '[setup] installing CUDA torch'
& $Python -m pip install torch torchvision torchaudio --index-url https://download.pytorch.org/whl/cu128

Write-Host '[setup] installing ComfyUI requirements'
& $Python -m pip install -r (Join-Path $Comfy 'requirements.txt')

$GgufNode = Join-Path $Comfy 'custom_nodes\ComfyUI-GGUF'
if (-not (Test-Path $GgufNode)) {
    Write-Host '[setup] cloning ComfyUI-GGUF (optional legacy support)'
    git clone https://github.com/molbal/ComfyUI-GGUF.git $GgufNode
}
Write-Host '[setup] installing gguf'
& $Python -m pip install -U gguf

Write-Host '[setup] downloading Nova Furry XL (IL v18.0 A) + SDXL FP16 Fix VAE'
& python (Join-Path $PSScriptRoot 'download-models.py') --comfy $Comfy
if ($LASTEXITCODE -ne 0) { throw 'model download failed' }

Write-Host '[setup] complete'
& $Python -c "import torch; print('torch', torch.__version__, 'cuda', torch.cuda.is_available(), torch.cuda.get_device_name(0) if torch.cuda.is_available() else '')"
