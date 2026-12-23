// 3. DIJKSTRA SHORTEST PATH ALGORITHM
    function computeDijkstraRoute() {
      while (routeGroup.children.length) routeGroup.remove(routeGroup.children[0]);
      routeCurve = null;
      setWalkRoutePoints(null); // reset Walk Route button until a valid path is found

      const startId = document.getElementById('start-select').value;
      const endId = document.getElementById('end-select').value;
      if (!startId || !endId || startId === endId) return;

      const dist = new Map();
      const prev = new Map();
      const visited = new Set();
      const pq = [{ id: startId, d: 0 }];

      graphNodes.forEach((_, id) => dist.set(id, Infinity));
      dist.set(startId, 0);

      while (pq.length > 0) {
        pq.sort((a, b) => a.d - b.d);
        const { id: curr } = pq.shift();
        if (visited.has(curr)) continue;
        visited.add(curr);
        if (curr === endId) break;

        const node = graphNodes.get(curr);
        if (!node) continue;
        node.neighbors.forEach((w, nextId) => {
          if (visited.has(nextId)) return;
          const cand = dist.get(curr) + w;
          if (cand < dist.get(nextId)) {
            dist.set(nextId, cand);
            prev.set(nextId, curr);
            pq.push({ id: nextId, d: cand });
          }
        });
      }

      if (dist.get(endId) === Infinity) {
        showToast('No road connection found between these two blocks.');
        return;
      }

      const pts = [];
      let curr = endId;
      while (curr) {
        const n = graphNodes.get(curr);
        pts.unshift(n.pos.clone().add(new THREE.Vector3(0, 0.9, 0)));
        curr = prev.get(curr);
      }

      if (pts.length >= 2) {
        routeCurve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.15);
        setWalkRoutePoints(pts); // <--- Enables the Walk Route button

        const tubeGeo = new THREE.TubeGeometry(routeCurve, Math.max(64, pts.length * 14), 0.85, 8, false);
        const tubeMat = new THREE.MeshStandardMaterial({ color: '#06b6d4', emissive: '#22d3ee', emissiveIntensity: 2.4 });
        routeGroup.add(new THREE.Mesh(tubeGeo, tubeMat));

        routePulseMesh = new THREE.Mesh(
          new THREE.SphereGeometry(1.8, 16, 16),
          new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#38bdf8', emissiveIntensity: 4 })
        );
        routeGroup.add(routePulseMesh);

        const meters = Math.round(dist.get(endId));
        document.getElementById('stat-dist').textContent = `${meters} m`;
        document.getElementById('stat-time').textContent = `${Math.max(1, Math.round(meters / 75))} min`;
        document.getElementById('stat-nodes').textContent = `${visited.size}`;
        document.getElementById('route-stats').classList.remove('hidden');
      }
    }