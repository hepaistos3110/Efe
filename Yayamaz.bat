@echo off
chcp 65001 >nul
cd /d "%~dp0"
python pc\yayamaz.py
if errorlevel 1 (
  echo.
  echo Python bulunamadi. https://www.python.org/downloads/ adresinden kurun
  echo ve kurulumda "Add Python to PATH" kutusunu isaretleyin.
  pause
)
