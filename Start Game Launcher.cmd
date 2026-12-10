@echo off
rem Starts the launcher with the Electron copy in node_modules (works without Node.js installed).
start "" "%~dp0node_modules\electron\dist\electron.exe" "%~dp0."
