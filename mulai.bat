@echo off
title Server Game TikTok LIVE - Tahta Sultan 3D
cd /d "%~dp0"
if not exist "node_modules\tiktok-live-connector" (
  echo Memasang komponen konektor TikTok LIVE...
  call npm install
)
echo Menyalakan Server Tahta Sultan 3D...
node server.mjs
pause
