@echo off
title KidGuard Upload
set CLI="C:\Program Files\Arduino IDE\resources\app\lib\backend\resources\arduino-cli.exe"
set SKETCH="d:\iot project\band-backend\esp32_code\esp32_band\esp32_band.ino"
set BUILD=%TEMP%\kg_build2
set FQBN=esp32:esp32:esp32
set PORT=COM3

echo Killing Arduino IDE...
taskkill /f /im "Arduino IDE.exe" >nul 2>&1
taskkill /f /im "arduino-cli.exe" >nul 2>&1
timeout /t 2 /nobreak >nul

echo Creating build folder...
if exist "%BUILD%" rmdir /s /q "%BUILD%"
mkdir "%BUILD%"

echo.
echo STEP 1: Compiling... (2-3 minutes)
echo.
%CLI% compile --fqbn %FQBN% --build-path "%BUILD%" %SKETCH%
if %ERRORLEVEL% NEQ 0 ( echo COMPILE FAILED & pause & exit /b 1 )

echo.
echo STEP 2: Uploading to COM3...
echo.
%CLI% upload --fqbn %FQBN% --port %PORT% --input-dir "%BUILD%" %SKETCH%
if %ERRORLEVEL% NEQ 0 ( echo UPLOAD FAILED & pause & exit /b 1 )

echo.
echo *** SUCCESS! Now press RESET button on ESP32 ***
echo OLED will show new screen in 3 seconds
echo.
pause
