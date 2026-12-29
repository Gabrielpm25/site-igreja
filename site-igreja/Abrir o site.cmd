@echo off
chcp 65001 >nul
title Site da igreja
cd /d "%~dp0"
node -e "process.exit(process.versions.node.split('.')[0] >= 20 ? 0 : 1)" 2>nul
if errorlevel 1 (
  echo.
  echo  Este computador precisa do Node.js, na versão 20 ou mais nova.
  echo  Instale pelo site nodejs.org e abra este arquivo de novo.
  echo.
  pause
  exit /b
)
node local\servidor.js %*
if errorlevel 1 pause
