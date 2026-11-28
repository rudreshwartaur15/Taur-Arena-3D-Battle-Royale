@echo off
cd /d "%~dp0"
echo.
echo  Downloads madhil sarvat navin "taur-arena" zip shodhat aahe...
powershell -NoProfile -Command "$z = Get-ChildItem \"$env:USERPROFILE\Downloads\" -Filter 'taur-arena*.zip' | Sort-Object LastWriteTime -Descending | Select-Object -First 1; if (-not $z) { 'Zip sapadli nahi. Adhi navin taur-arena.zip download kara.'; exit }; Expand-Archive -Force -LiteralPath $z.FullName -DestinationPath (Split-Path -Parent '%~dp0.'); 'UPDATE ZALA: ' + $z.Name + '  (' + $z.LastWriteTime + ')'"
echo.
echo  Aata server band asel tar "START GAME.bat" var double-click kara.
pause
