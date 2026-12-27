@echo off
setlocal
cd /d "%~dp0" || exit /b 1
where.exe node >nul 2>&1
if errorlevel 1 (
  echo Node.js 24 kerak. https://nodejs.org
  pause
  exit /b 1
)
set "PORT=3588"
set "HOST=127.0.0.1"
node -e "fetch('http://127.0.0.1:3588/',{signal:AbortSignal.timeout(1700)}).then(r=>r.text()).then(h=>process.exit(h.includes('PlayStation Prokat')?0:2)).catch(()=>process.exit(1))"
if errorlevel 2 (
  echo 3588 portida boshqa sayt ishlayapti.
  pause
  exit /b 1
)
if not errorlevel 1 (
  start "" "http://localhost:3588/"
  exit /b 0
)
echo http://localhost:3588/
echo Sayt ishlashi uchun shu oynani ochiq qoldiring.
node server.js
if errorlevel 1 pause

