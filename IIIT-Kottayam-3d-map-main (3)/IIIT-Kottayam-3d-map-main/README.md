# IIIT Kottayam 3D Campus Navigator

An interactive browser-based 3D campus map and pathfinding web application for **IIIT Kottayam (Valavoor Campus)** built with **Three.js**, **Tailwind CSS**, and **Dijkstra's shortest-path algorithm**.

## Key Features
* **Exact 3D Terrain & Diorama (`Collegemap_diorama.glb`)** — Western Ghats elevation coloring, styled roads vs. pedestrian paths, and procedural building window textures with Day/Night emissive glow.
* **Custom Campus Landmarks** — Procedural **IIIT Kottayam Main Entrance** gate on `Road-15`, plus relocated **Football Ground** and **Basketball Court** with concrete retaining plinths.
* **Dijkstra Shortest-Path Routing** — Computes the optimal route over the real road-network graph, rendering a glowing 3D cyan tube with distance, estimated walk time, and explored node count.
* **Guided "Walk Route" Camera Tour** — Smooth eye-level first-person camera glide along the calculated shortest path using `THREE.CatmullRomCurve3`.
* **Day / Night Mode & Decor Toggle** — Switch lighting, lit windows, glowing gate signboard, rooftop solar panels, street lamps, and trees.

## Run Locally
Because browsers block loading `.glb` files directly via `file://`, run a lightweight local server from the project folder:

```bash
cd Campus-map
python -m http.server 8000
# or: npx serve
