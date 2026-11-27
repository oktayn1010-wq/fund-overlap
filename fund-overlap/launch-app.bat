@echo off
rem Opens the Fund Overlap Explorer at http://localhost:8000/explorer.html
rem (The study guide app is at http://localhost:8000/fund-overlap-app.html)
rem Close this window (or press Ctrl+C) to stop it.
cd /d "%~dp0"
start "" http://localhost:8000/explorer.html
.venv\Scripts\python.exe server.py
