@echo off
chcp 65001 >nul
cd /d "%~dp0"
title 681 - official server
"%~dp0node.exe" boot.mjs
echo.
echo The server has stopped.
if not defined CI pause
