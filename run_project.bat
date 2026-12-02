@echo off
setlocal

where node.exe >nul 2>&1 || (
  echo Install Node.js before launching VidyAstra.
  exit /b 1
)
if not exist "%~dp0backend\node_modules" goto dependencies
if not exist "%~dp0frontend\node_modules" goto dependencies

set "VIDYASTRA_PYTHON=%~dp0AI_Architecture\venv\Scripts\python.exe"
if not exist "%VIDYASTRA_PYTHON%" set "VIDYASTRA_PYTHON=%~dp0.venv\Scripts\python.exe"
if not exist "%VIDYASTRA_PYTHON%" (
  echo Create the AI_Architecture Python virtual environment and install its requirements.
  exit /b 1
)

curl.exe -fsS --max-time 2 http://127.0.0.1:5000/health 2>nul | findstr /c:"System is running" >nul
if errorlevel 1 start "VidyAstra API" /d "%~dp0backend" cmd /k node server.js
curl.exe -fsS --max-time 2 http://127.0.0.1:8000/api/ai/health 2>nul | findstr /i /c:"version" >nul
if errorlevel 1 start "VidyAstra AI" /d "%~dp0AI_Architecture" cmd /k ""%VIDYASTRA_PYTHON%" run_api.py"
curl.exe -fsS --max-time 2 http://127.0.0.1:5173/ 2>nul | findstr /i /c:"VidyastraAI" >nul
if errorlevel 1 start "VidyAstra Frontend" /d "%~dp0frontend" cmd /k npm run dev -- --host 127.0.0.1 --strictPort
echo Open http://127.0.0.1:5173 when the services are ready.
exit /b 0

:dependencies
echo Run npm ci in both backend and frontend before launching VidyAstra.
exit /b 1
