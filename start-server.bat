@echo off
cd /d "%~dp0"
echo ====================================================
echo   JNOLOGY Portfolio ^& Admin Control Server
echo   Public Portfolio : http://localhost:3000
echo   Admin Dashboard  : http://localhost:3000/admin
echo ====================================================
node --no-warnings server.js
pause
