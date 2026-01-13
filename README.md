# FIT Swim Workbench

A lightweight, browser-based tool for previewing and adjusting swim workouts from FIT files.

## Features

- Upload a FIT file and inspect device, sport, and swim metadata.
- Visualize heart rate and stroke cadence timelines.
- Adjust start time, trim window, and pool length.
- Export a JSON audit of edits (FIT re-encoding is not yet supported).

## Run locally

Open `app/index.html` in your browser (or serve the `app` directory with any static file server).

Example:

```bash
python -m http.server 8000 --directory app
```

Then visit `http://localhost:8000`.
