@echo off
cd /d "%~dp0"
where node >nul 2>nul || (echo Install Node.js 22+ from https://nodejs.org/ first. & pause & exit /b 1)
echo Open http://127.0.0.1:17862 in your browser
node server.mjs
pause
