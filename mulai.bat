@echo off
title Warkop Chaos 3D - TikTok LIVE
cd /d "%~dp0"
echo Menjalankan server Warkop Chaos 3D di http://localhost:3430 ...
start "" "http://localhost:3430/panel"
start "" "http://localhost:3430/game.html"
node server.mjs
pause
