@echo off
chcp 65001 >nul
cd /d "%~dp0website"
where node >nul 2>nul
if errorlevel 1 (
 echo Vui lòng cài Node.js LTS, sau đó mở lại tệp này.
 pause
 exit /b 1
)
start "" /b cmd /c "timeout /t 2 /nobreak >nul & start http://127.0.0.1:4173"
node server.cjs
pause
