@echo off
cd /d "%~dp0"
node build-offline.cjs
if errorlevel 1 (
  pause
  exit /b 1
)
start "" "..\..\Tlipoca.html"
