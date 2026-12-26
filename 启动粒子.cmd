@echo off
setlocal
pushd "%~dp0" || exit /b 1
title Astra Particles
chcp 65001 >nul
where.exe node.exe >nul 2>&1
if errorlevel 1 (
  echo Node.js not found. Please use Astra.exe.
  pause
  popd
  exit /b 1
)
if /I "%~1"=="--no-open" (
  node.exe "src\serve.cjs" --no-open
) else (
  node.exe "src\serve.cjs"
)
if errorlevel 1 pause
popd
