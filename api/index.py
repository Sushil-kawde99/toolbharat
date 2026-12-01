"""Vercel Serverless Function entrypoint for ToolBharat."""

from __future__ import annotations

import sys
from pathlib import Path

# Ensure repository root is on sys.path for reliable imports on Vercel
ROOT_DIR = str(Path(__file__).resolve().parent.parent)
if ROOT_DIR not in sys.path:
    sys.path.insert(0, ROOT_DIR)

from app.main import app  # noqa: E402, F401
