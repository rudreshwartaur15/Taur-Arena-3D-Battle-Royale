@echo off
title TAUR ARENA 3D server
cd /d "%~dp0"
echo.
echo  Phone/laptop browser madhe khalil IPv4 address + :3000 taka, udaharan http://192.168.1.5:3000
ipconfig | findstr /i "IPv4"
echo.
if exist "%~dp0..\node\node.exe" goto usenode
if exist "%~dp0node\node.exe" goto uselocal
node server\index.js
goto end
:usenode
"%~dp0..\node\node.exe" server\index.js
goto end
:uselocal
"%~dp0node\node.exe" server\index.js
:end
echo.
echo  Server band zala. Upar error asel tar tyacha photo pathva.
pause
