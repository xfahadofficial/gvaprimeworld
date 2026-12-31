@echo off
cd /d "%~dp0"
node -e "fetch('http://127.0.0.1:5050/').then(r=>r.text()).then(s=>process.exit(s.includes('GVA')?0:1)).catch(()=>process.exit(1))"
if errorlevel 1 (
  start "Prime World local server" /min node server.mjs
  timeout /t 2 /nobreak >nul
)
start "" "http://127.0.0.1:5050/"
