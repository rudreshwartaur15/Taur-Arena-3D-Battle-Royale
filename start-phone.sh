#!/data/data/com.termux/files/usr/bin/sh
# Run the game server on an Android phone (Termux). Usage:  sh start-phone.sh
command -v node >/dev/null 2>&1 || { echo "Installing Node.js (one time)..."; pkg update -y && pkg install -y nodejs; }
cd "$(dirname "$0")" && node server/index.js
