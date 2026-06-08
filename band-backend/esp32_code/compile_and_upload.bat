@echo off
setlocal
title KidGuard - Upload to ESP32

set CLI="C:\Program Files\Arduino IDE\resources\app\lib\backend\resources\arduino-cli.exe"
set SKETCH="d:\iot project\band-backend\esp32_code\esp32_band\esp32_band.ino"
set FQBN=esp32:esp32:esp32
set PORT=COM3
set BUILD=%TEMP%\kg_fresh_build

echo ============================================
echo   KidGuard Band v3.4 - Upload to ESP32
echo ============================================
echo.
echo COM3 detected. Starting upload...
echo.

REM Upload using the already-compiled binary in build folder
%CLI% upload --fqbn %FQBN% --port %PORT% --input-dir "%BUILD%" %SKETCH%

if %ERRORLEVEL% NEQ 0 (
  echo.
  echo Upload failed. Recompiling first...
  echo.
  if exist "%BUILD%" rmdir /s /q "%BUILD%"
  mkdir "%BUILD%"
  %CLI% compile --fqbn %FQBN% --build-path "%BUILD%" %SKETCH%
  if %ERRORLEVEL% NEQ 0 (
    echo COMPILE FAILED
    pause
    exit /b 1
  )
  %CLI% upload --fqbn %FQBN% --port %PORT% --input-dir "%BUILD%" %SKETCH%
  if %ERRORLEVEL% NEQ 0 (
    echo UPLOAD FAILED - Hold BOOT button on ESP32 and try again
    pause
    exit /b 1
  )
)

echo.
echo ============================================
echo   UPLOADED! ESP32 is resetting now...
echo ============================================
echo.
echo Watch your OLED - it will show:
echo   1. "KidGuard / Booting..." splash
echo   2. QR code (for 45 seconds)
echo   3. Live sensor data
echo.
echo Connect phone to WiFi: Taranpreet / taran123
echo Open: http://192.168.4.1
echo.
pause
