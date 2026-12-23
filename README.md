# IIIT Kottayam 3D Campus Navigator

Same code as the original single `index.html`, only split into files.
Nothing inside the code or comments was changed.

## Run it
The browser blocks loading the .glb when you double-click index.html, so use a tiny local server:

    cd campus-map
    python -m http.server 8000      (or: npx serve)

Then open http://localhost:8000  (internet is needed: Tailwind and Three.js load from CDNs).

## Files
index.html            page markup (HTML) + script tags, in the original order
css/style.css         the original <style> block
js/scene.js           1. scene, camera, renderer, controls, lights, groups
js/state.js           app state variables + showToast()
js/campus.js          2. mountCampusGLB(): terrain, roads, buildings, decor, Dijkstra graph
js/dijkstra.js        3. computeDijkstraRoute(): the algorithm + route tube
js/ui.js              4. dropdowns, bottom buttons, pins, camera fly-to
js/events.js          5. button listeners, GLB file picker, window resize
js/main.js            6. animation loop + auto-load of Collegemap_diorama.glb
Collegemap_diorama.glb  the model (must stay next to index.html, the code loads './Collegemap_diorama.glb')
index.original.html   untouched backup of your original file

The js files MUST load in the order listed in index.html.
