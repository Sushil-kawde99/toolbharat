@echo off
title ToolBharat Studio (Localhost:8000)
echo Starting ToolBharat on http://127.0.0.1:8000 ...
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
pause
