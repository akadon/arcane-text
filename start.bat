@echo off
setlocal
title Arcane Text
cd /d "%~dp0" || goto failed

where node.exe >nul 2>&1 || goto missing
where npm.cmd >nul 2>&1 || goto missing

if not exist "node_modules\vite\bin\vite.js" (
    echo Installing Arcane Text dependencies for the first run...
    call npm.cmd ci
    if errorlevel 1 goto failed
)

:: Auto-start local ComfyUI art engine in a minimized window if installed and not already listening
if exist "C:\ComfyUI\.venv\Scripts\python.exe" (
    powershell -NoProfile -Command "if (Get-NetTCPConnection -LocalPort 8188 -State Listen -ErrorAction SilentlyContinue) { exit 0 } else { exit 1 }" >nul 2>&1
    if errorlevel 1 (
        echo Starting local ComfyUI art engine in background...
        start "Arcane Text - ComfyUI" /MIN powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0tools\start-comfy.ps1"
    ) else (
        echo ComfyUI is already running on http://127.0.0.1:8188
    )
)

:: Auto-start optional local GLiNER2.5 CPU extraction sidecar if installed and port 8788 is free
if exist "%~dp0tools\gliner-sidecar.py" (
    where python.exe >nul 2>&1
    if not errorlevel 1 (
        python -c "import gliner" >nul 2>&1
        if not errorlevel 1 (
            powershell -NoProfile -Command "if (Get-NetTCPConnection -LocalPort 8788 -State Listen -ErrorAction SilentlyContinue) { exit 0 } else { exit 1 }" >nul 2>&1
            if errorlevel 1 (
                echo Starting optional local GLiNER sidecar in background...
                start "Arcane Text - GLiNER Sidecar" /MIN python "%~dp0tools\gliner-sidecar.py"
            )
        )
    )
)

:: If Arcane Text is already running on port 5173, just open it in the browser
powershell -NoProfile -Command "if (Get-NetTCPConnection -LocalPort 5173 -State Listen -ErrorAction SilentlyContinue) { exit 0 } else { exit 1 }" >nul 2>&1
if not errorlevel 1 (
    echo Arcane Text is already running on http://localhost:5173/
    start "" "http://localhost:5173/"
    exit /b 0
)

echo Starting Arcane Text. Keep this window open while playing.
echo Press Ctrl+C to stop the server.
call npm.cmd run dev -- --open
if errorlevel 1 goto failed
exit /b 0

:missing
echo Please install Node.js LTS with npm from https://nodejs.org/ and try again.
pause
exit /b 1

:failed
echo Arcane Text could not start. Check the messages above.
pause
exit /b 1
