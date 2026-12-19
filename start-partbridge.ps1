# PartBridge One-Click Startup Script (Backend FastAPI + Frontend Vite)
$root = Split-Path -Parent $MyInvocation.MyCommand.Path

Write-Host "Starting PartBridge FastAPI Backend on http://127.0.0.1:8000 ..." -ForegroundColor Cyan
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$root\backend'; python -m uvicorn main:app --host 127.0.0.1 --port 8000 --reload"

Start-Sleep -Seconds 2

Write-Host "Starting PartBridge React Frontend on http://localhost:5173 ..." -ForegroundColor Green
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$root\frontend'; npm run dev"

Write-Host "PartBridge is launching! Open http://localhost:5173 in your browser." -ForegroundColor Yellow
