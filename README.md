# TAUR ARENA 3D

## Start (Windows pen drive)
- E:\START GAME.bat var double-click (Node: E:\node\node.exe). Black window madhe dilela address (http://192.168.x.x:3000) sarvanchya Chrome madhe taka.
- Firewall: PowerShell (Admin): New-NetFirewallRule -DisplayName "TAUR ARENA" -Direction Inbound -Protocol TCP -LocalPort 3000 -Action Allow -Profile Any
- OFFLINE: pahilyanda internet var server chalu kara - three.js apoap taur-arena\public\vendor\three.min.js madhe save hoto. Nantar internet nasta pan chalto (fakt same Wi-Fi/hotspot).

## Room join
Room PIN = 6 digit number (lobby madhe disto). Friends: PIN taka kinva invite link vapra.

## Controls (PC)
WASD move, Mouse look, LMB fire, RMB aim, R reload, E pickup/revive (hold), F vehicle, 1-3 guns, G grenade, H heal (medkit/bandage) / revive downed mate with medkit,
J energy drink, B scope cycle, C crouch, Z prone, Space jump/parachute, 7/8/9/0 squad commands (follow/hold/attack/regroup).

## Tests: npm test   |  Known gaps: see chat (bots don't drive/climb stairs; models procedural).
