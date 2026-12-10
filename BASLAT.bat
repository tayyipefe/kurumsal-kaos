@echo off
title Kurumsal Kaos
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo   Node.js bulunamadi.
  echo   Once https://nodejs.org adresinden Node.js ^(LTS^) kur,
  echo   sonra bu dosyaya tekrar cift tikla.
  echo.
  pause
  exit /b 1
)
node server\index.js --open
echo.
echo   Oyun sunucusu kapandi.
pause
