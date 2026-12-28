@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
  echo Install Node.js 22.22 or later from https://nodejs.org and try again.
  pause
  exit /b 1
)
if not exist .env (
  copy .env.example .env >nul
  echo Add your AGENT-enabled FAL_KEY in Notepad, save it and close Notepad.
  start /wait notepad ".env"
)
if not exist node_modules (
  call npm ci
  if errorlevel 1 goto :failed
)
echo Starting Canvas on http://localhost:3000 ...
start "" powershell -NoProfile -Command "Start-Sleep -Seconds 3; Start-Process 'http://localhost:3000'"
call npm run dev
exit /b
:failed
echo Dependency installation failed. Check your internet connection.
pause
