@echo off
chcp 65001 >nul
cd /d "%~dp0"
title 681 - official test server
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is missing. Install the LTS version from https://nodejs.org and start this file again.
  pause
  exit /b 1
)
if not exist official\node_modules\pg (
  echo First start: preparing the server...
  call npm ci --omit=dev && call npm --prefix official ci && node desktop\fetch-tunnel.mjs
  if errorlevel 1 (
    echo The preparation failed. Send this text to Claude.
    pause
    exit /b 1
  )
)
echo.
echo In the launcher choose "join a server" and type: localhost:8681
echo Stop the server with Ctrl+C and wait for it to save.
echo.
if defined LINK goto run
choice /C YN /T 20 /D Y /M "Open the world to players on the internet (Y in 20 seconds)"
if errorlevel 2 (set LINK=0) else (set LINK=1)
:run
node official\start.js
pause
