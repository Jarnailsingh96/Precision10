# Precision10 — ISSF 10m Air Pistol Training & Score Tracker

A zero-dependency, responsive web application built for 10m air pistol shooters to log matches, analyze shot groups, and track training progress.

## Live Demo
🔗 [Launch Precision10](https://jarnailsingh96.github.io/precision10/)

## Features
- **ISSF Match & Finals Modes:** Supports 60-shot Qualification matches (integer scoring `10X`–`0` with a 75-minute countdown timer) and 10/24-shot Finals drills (decimal scoring `10.0`–`10.9`).
- **Interactive 10m Target Card:** Click or tap shot placements on a scaled 170×170 mm ISSF target to auto-calculate scores and track live Mean Point of Impact (MPI) windage/elevation drift.
- **Series & Trend Analytics:** Tracks 10-shot series consistency (`S1–S6`), plots chronological `Avg / Shot` and `10X` trends, logs dry-fire/equipment notes, and exports/imports data as JSON or CSV.

## Tech Stack
- HTML5, CSS3 (Custom Properties, Light/Dark Themes), Vanilla JavaScript (ES6+), HTML5 Canvas/SVG, `localStorage`.
