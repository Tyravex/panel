@echo off
cd /d "%~dp0"
node scripts\installation\configurator\start.cjs --open
if errorlevel 1 pause
