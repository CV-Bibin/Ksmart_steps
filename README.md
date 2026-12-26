# K-SMART e-DCR Studio Pro v4

A modern two-mode Kerala building permit CAD workbench built with React + TypeScript + Tailwind + Firebase + Groq (`qwen/qwen3.8-27b`).

## Two Modes on the Main Home Page
1. **Option 01 — K-SMART Manual Step-by-Step Builder & KMBR/KPBR 2019 Rules Studio:**
   - Complete 20-step AutoCAD workflow from `https://youtu.be/nozQC9l8aeM` with direct video timestamp links, copyable AutoCAD commands, target layers & ACI color swatches, interactive checklists, trap warnings, starter `.LSP` generator, and Malayalam/English AI Coach.
   - Interactive **KMBR 2019 / KPBR 2019 (+ Oct 2025 & Aug 2026 Amendments) Rules Calculator & Reference** covering Setbacks (Table 4 + Road Margin + >10m Height Modifier + Small Plot <= 125 m² + Tiny Plot <= 81 m²), Coverage %, FSI (Free vs Additional Fee), RWH Storage, Urban Forestry Trees, Self-Certification eligibility, Room Sizes, Staircases, and Deductions.
2. **Option 02 — Upload & Check Existing Drawing (.DXF Pre-Scrutiny App):**
   - Full v3.1 automated workflow: Plot Coordinate CRZ/Zone Checker, 2D CAD Canvas with yellow vertex markers, Common K-SMART Error Radar, all 38 official Ver 3.1 `PLANINFO` keys, Sample Vault diffing, Important Files Vault (IndexedDB + Firebase Cloud), and Groq 401-proof API Key Tester.

## Quick Start
```bash
npm install
npm run dev
```
