// Persistent group so all campus building entrances stay visible permanently
    let permanentEntrancesGroup = null;
    const placedEntrances = [];
    let entrancesBuiltForNodeCount = 0;

    // Multi-side building-to-road graph enhancement state
    const buildingIdSet = new Set();
    let graphEnhancedForNodeCount = 0;

    // Active destination gate info for facing the gate when Walk Route stops
    let activeEndGate = null;
    let walkWatcherBound = false;
    let walkMonitorActive = false;
    let gateFaceAnimId = null;

    function initEntrancesGroup() {
      if (!permanentEntrancesGroup && typeof scene !== 'undefined') {
        permanentEntrancesGroup = new THREE.Group();
        permanentEntrancesGroup.name = 'PermanentBuildingEntrances';
        scene.add(permanentEntrancesGroup);
      }
    }

    function normalizeKey(str) {
      return String(str || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    }

    // Format building IDs like "Academic_Block_-_2" -> "ACADEMIC BLOCK - 2"
    function formatBuildingLabel(raw) {
      if (!raw) return 'ENTRANCE';
      return String(raw)
        .replace(/_/g, ' ')
        .replace(/\s*-\s*/g, ' - ')
        .replace(/\s+/g, ' ')
        .trim()
        .toUpperCase();
    }

    // Create crisp canvas texture for the building name signboard above the gate
    function createSignTexture(buildingName) {
      const canvas = document.createElement('canvas');
      canvas.width = 1024;
      canvas.height = 200;
      const ctx = canvas.getContext('2d');

      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
      ctx.lineWidth = 6;
      ctx.strokeRect(10, 10, canvas.width - 20, canvas.height - 20);

      const text = formatBuildingLabel(buildingName);
      let fontSize = 66;
      ctx.font = `700 ${fontSize}px system-ui, -apple-system, Segoe UI, sans-serif`;
      while (ctx.measureText(text).width > 920 && fontSize > 28) {
        fontSize -= 3;
        ctx.font = `700 ${fontSize}px system-ui, -apple-system, Segoe UI, sans-serif`;
      }

      ctx.fillStyle = '#f8fafc';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, canvas.width / 2, canvas.height / 2 + 4);

      const tex = new THREE.CanvasTexture(canvas);
      tex.needsUpdate = true;
      return tex;
    }

    // Smoothly turn camera to face the destination gate & signboard when Walk Route stops
    function faceDestinationGate(gateInfo) {
      if (!gateInfo || typeof camera === 'undefined') return;
      if (gateFaceAnimId) cancelAnimationFrame(gateFaceAnimId);

      const startPos = camera.position.clone();
      const targetPos = gateInfo.doorPos.clone()
        .addScaledVector(gateInfo.normal, 10.5)
        .add(new THREE.Vector3(0, 3.6, 0));

      const lookTarget = gateInfo.doorPos.clone().add(new THREE.Vector3(0, 3.5, 0));
      const startLook = (typeof controls !== 'undefined' && controls && controls.target)
        ? controls.target.clone()
        : startPos.clone().add(camera.getWorldDirection(new THREE.Vector3()).multiplyScalar(10));

      const duration = 650;
      const t0 = performance.now();

      function step(now) {
        const p = Math.min(1, (now - t0) / duration);
        const ease = 1 - Math.pow(1 - p, 3);

        camera.position.lerpVectors(startPos, targetPos, ease);
        if (typeof controls !== 'undefined' && controls && controls.target) {
          controls.target.lerpVectors(startLook, lookTarget, ease);
          controls.update();
        } else {
          camera.lookAt(lookTarget);
        }

        if (p < 1) {
          gateFaceAnimId = requestAnimationFrame(step);
        } else {
          gateFaceAnimId = null;
        }
      }

      gateFaceAnimId = requestAnimationFrame(step);
    }

    function setupWalkStopFaceGate() {
      if (walkWatcherBound) return;
      const walkBtn =
        document.getElementById('walkRouteBtn') ||
        document.getElementById('walk-route-btn') ||
        Array.from(document.querySelectorAll('button')).find((b) => /walk\s*route/i.test(b.textContent || ''));

      if (!walkBtn) return;
      walkWatcherBound = true;

      const cancelFaceAnim = () => {
        if (gateFaceAnimId) {
          cancelAnimationFrame(gateFaceAnimId);
          gateFaceAnimId = null;
        }
      };
      window.addEventListener('pointerdown', cancelFaceAnim, { passive: true });
      window.addEventListener('wheel', cancelFaceAnim, { passive: true });

      walkBtn.addEventListener('click', () => {
        if (!activeEndGate) return;

        setTimeout(() => {
          if (!activeEndGate || typeof camera === 'undefined') return;
          const label = (walkBtn.textContent || '').trim();
          const walkingNow = !/walk\s*route/i.test(label);

          if (!walkingNow) {
            walkMonitorActive = false;
            return;
          }

          if (walkMonitorActive) return;
          walkMonitorActive = true;

          let lastCamPos = camera.position.clone();
          let stillFrames = 0;

          function monitorWalk() {
            if (!walkMonitorActive || !activeEndGate) return;

            const currentLabel = (walkBtn.textContent || '').trim();
            const moved = camera.position.distanceTo(lastCamPos);
            lastCamPos.copy(camera.position);

            const nearDest = camera.position.distanceTo(activeEndGate.doorPos) < 26;
            const labelReset = /walk\s*route/i.test(currentLabel);

            if (moved < 0.015) stillFrames++;
            else stillFrames = 0;

            if (labelReset || (nearDest && stillFrames > 14)) {
              walkMonitorActive = false;
              if (nearDest) faceDestinationGate(activeEndGate);
              return;
            }

            requestAnimationFrame(monitorWalk);
          }

          requestAnimationFrame(monitorWalk);
        }, 120);
      });
    }

    // Helper 1: Collect only tall building meshes (skip roads, terrain, routeGroup, doors)
    function getBuildingMeshes() {
      const meshes = [];
      const skipNames = /terrain|ground|land|hill|road|path|walk|grass|sky|tree|lamp|solar|court|field|plinth/i;
      const box = new THREE.Box3();
      const size = new THREE.Vector3();

      scene.traverse((obj) => {
        if (!obj.isMesh || !obj.visible) return;
        let p = obj;
        while (p) {
          if (p === routeGroup || p === permanentEntrancesGroup) return;
          p = p.parent;
        }
        if (skipNames.test(obj.name || '')) return;

        box.setFromObject(obj);
        box.getSize(size);
        if (size.y < 3.0) return;

        meshes.push(obj);
      });
      return meshes;
    }

    function distToBoxXZ(p, box) {
      const dx = Math.max(box.min.x - p.x, 0, p.x - box.max.x);
      const dz = Math.max(box.min.z - p.z, 0, p.z - box.max.z);
      return Math.hypot(dx, dz);
    }

    function findMeshesForBuilding(bId, bPos, allBuildingMeshes) {
      const targetKey = normalizeKey(bId);
      const matched = [];

      for (const m of allBuildingMeshes) {
        let p = m;
        for (let depth = 0; depth < 3 && p; depth++) {
          if (p.name && normalizeKey(p.name) === targetKey) {
            matched.push(m);
            break;
          }
          p = p.parent;
        }
      }
      if (matched.length > 0) return matched;

      // Fallback: pick the building mesh whose footprint contains or is closest to bPos
      let bestMesh = null;
      let bestDist = Infinity;
      const box = new THREE.Box3();

      for (const m of allBuildingMeshes) {
        box.setFromObject(m);
        const d = distToBoxXZ(bPos, box);
        if (d < bestDist) {
          bestDist = d;
          bestMesh = m;
        }
      }
      return (bestMesh && bestDist < 12) ? [bestMesh] : [];
    }

    // Connect each building to nearby roads on ALL clear sides (N/E/S/W) so Dijkstra takes the true shortest path
    function enhanceCampusGraph() {
      if (typeof graphNodes === 'undefined' || !graphNodes || graphNodes.size === 0) return;
      const selectEl = document.getElementById('start-select');
      if (!selectEl || selectEl.options.length === 0) return;
      if (graphEnhancedForNodeCount === graphNodes.size && buildingIdSet.size > 0) return;

      buildingIdSet.clear();
      for (const opt of selectEl.options) {
        if (opt.value) buildingIdSet.add(opt.value);
      }

      const allBuildingMeshes = getBuildingMeshes();
      if (allBuildingMeshes.length === 0) return;

      // Collect all road vertices once
      const roadNodes = [];
      graphNodes.forEach((node, id) => {
        if (!buildingIdSet.has(id) && node && node.pos && node.neighbors && node.neighbors.size > 0) {
          roadNodes.push({ id, node });
        }
      });
      if (roadNodes.length === 0) return;

      const raycaster = new THREE.Raycaster();
      const skipOutdoor = /main.?entrance|football|basketball|ground/i;
      const maxConnectDist = 28; // connect roads passing within 28 units of any side of the building

      for (const bId of buildingIdSet) {
        if (skipOutdoor.test(bId)) continue;
        const bNode = graphNodes.get(bId);
        if (!bNode || !bNode.pos) continue;

        const ownMeshes = findMeshesForBuilding(bId, bNode.pos, allBuildingMeshes);
        if (ownMeshes.length === 0) continue;

        const ownSet = new Set(ownMeshes);
        const otherMeshes = allBuildingMeshes.filter((m) => !ownSet.has(m));

        const bBox = new THREE.Box3();
        ownMeshes.forEach((m) => bBox.expandByObject(m));
        const bCenter = new THREE.Vector3();
        bBox.getCenter(bCenter);

        // Group nearby road nodes into 8 angular sectors around the building
        const sectors = Array.from({ length: 8 }, () => []);
        for (const r of roadNodes) {
          const p = r.node.pos;
          const dXZ = distToBoxXZ(p, bBox);
          if (dXZ < 0.3 || dXZ > maxConnectDist) continue;
          if (Math.abs(p.y - bNode.pos.y) > 25) continue;

          const angle = Math.atan2(p.z - bCenter.z, p.x - bCenter.x);
          const sec = Math.floor(((angle + Math.PI) / (Math.PI * 2)) * 8) % 8;
          sectors[sec].push({ id: r.id, node: r.node, dXZ });
        }

        const chosenPositions = [];
        // Keep track of already connected neighbor positions
        bNode.neighbors.forEach((_, existingNbId) => {
          const nb = graphNodes.get(existingNbId);
          if (nb && nb.pos) chosenPositions.push(nb.pos.clone());
        });

        for (const list of sectors) {
          if (list.length === 0) continue;
          list.sort((a, b) => a.dXZ - b.dXZ);

          const tries = Math.min(5, list.length);
          for (let i = 0; i < tries; i++) {
            const cand = list[i];
            const rp = cand.node.pos;

            // Avoid clustering duplicate links right next to an existing one
            let tooClose = false;
            for (const cp of chosenPositions) {
              if (cp.distanceTo(rp) < 16) {
                tooClose = true;
                break;
              }
            }
            if (tooClose) continue;

            // Ensure no OTHER building blocks the line from this road node to this building
            const targetPt = new THREE.Vector3(
              THREE.MathUtils.clamp(rp.x, bBox.min.x, bBox.max.x),
              rp.y + 1.5,
              THREE.MathUtils.clamp(rp.z, bBox.min.z, bBox.max.z)
            );
            const origin = new THREE.Vector3(rp.x, rp.y + 1.5, rp.z);
            const dir = new THREE.Vector3().subVectors(targetPt, origin);
            const distToWall = dir.length();

            let blocked = false;
            if (distToWall > 0.5 && otherMeshes.length > 0) {
              raycaster.set(origin, dir.normalize());
              raycaster.near = 0.2;
              raycaster.far = distToWall - 0.3;
              const hits = raycaster.intersectObjects(otherMeshes, false);
              if (hits.length > 0) blocked = true;
            }
            if (blocked) continue;

            const weight = Math.max(2, cand.dXZ + 2);
            bNode.neighbors.set(cand.id, weight);
            cand.node.neighbors.set(bId, weight);
            chosenPositions.push(rp.clone());
            break;
          }
        }
      }

      graphEnhancedForNodeCount = graphNodes.size;
    }

    // Helper 2: Raycast from the ROAD toward the BUILDING to find the exact OUTER wall
    function findOuterWallPoint(pts, isStart, wallMeshes) {
      const raycaster = new THREE.Raycaster();
      const maxSteps = Math.min(12, pts.length - 1);

      for (let step = 1; step <= maxSteps; step++) {
        const outsideIdx = isStart ? step : (pts.length - 1 - step);
        const insideIdx = isStart ? (step - 1) : (pts.length - step);
        const outPt = pts[outsideIdx];
        const inPt = pts[insideIdx];

        const horizDir = new THREE.Vector3(inPt.x - outPt.x, 0, inPt.z - outPt.z);
        const segLen = horizDir.length();
        if (segLen < 0.05) continue;
        horizDir.normalize();

        const roadGroundY = outPt.y - 0.9;
        const midGroundY = ((outPt.y + inPt.y) * 0.5) - 0.9;
        const testYs = [
          roadGroundY + 1.8,
          roadGroundY + 3.8,
          midGroundY + 2.0,
          midGroundY + 5.0,
          roadGroundY + 0.6
        ];

        for (const ty of testYs) {
          const origin = new THREE.Vector3(outPt.x, ty, outPt.z);
          raycaster.set(origin, horizDir);
          raycaster.near = 0.05;
          raycaster.far = segLen + 0.5;

          const hits = raycaster.intersectObjects(wallMeshes, false);
          for (const hit of hits) {
            if (!hit.face) continue;

            const worldNormal = hit.face.normal.clone().transformDirection(hit.object.matrixWorld);
            if (Math.abs(worldNormal.y) > 0.35) continue;

            worldNormal.y = 0;
            if (worldNormal.lengthSq() < 0.001) continue;
            worldNormal.normalize();

            if (worldNormal.dot(horizDir) > 0) worldNormal.negate();

            const frac = Math.min(1, hit.distance / segLen);
            const groundY = THREE.MathUtils.lerp(outPt.y, inPt.y, Math.min(0.4, frac)) - 0.9;

            const doorPos = new THREE.Vector3(hit.point.x, groundY, hit.point.z)
              .addScaledVector(worldNormal, 0.25);

            const routeStop = new THREE.Vector3(hit.point.x, groundY + 0.75, hit.point.z)
              .addScaledVector(worldNormal, 2.3);

            return { found: true, doorPos, normal: worldNormal, routeStop, keepIdx: outsideIdx };
          }
        }
      }

      const fallbackIdx = isStart ? 1 : (pts.length - 2);
      const roadPt = pts[fallbackIdx];
      const targetPt = isStart ? pts[0] : pts[pts.length - 1];
      const normal = new THREE.Vector3(roadPt.x - targetPt.x, 0, roadPt.z - targetPt.z);
      if (normal.lengthSq() < 0.001) normal.set(0, 0, 1);
      else normal.normalize();

      return {
        found: false,
        doorPos: new THREE.Vector3(roadPt.x, roadPt.y - 0.9, roadPt.z),
        normal,
        routeStop: roadPt.clone(),
        keepIdx: fallbackIdx
      };
    }

    // Helper 3: Modern architectural glass Building Entrance WITH Building Name Signboard
    function createBuildingEntrance(doorPos, outwardNormal, buildingName = 'ENTRANCE') {
      const entrance = new THREE.Group();

      const wallWhiteMat = new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.65, metalness: 0.05 });
      const graniteMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.75, metalness: 0.08 });
      const stepTrimMat = new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.7 });
      const metalMat = new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.7, roughness: 0.28 });

      // 1. Sleek Granite Steps
      const basePlinth = new THREE.Mesh(new THREE.BoxGeometry(6.0, 0.9, 2.5), stepTrimMat);
      basePlinth.position.set(0, -0.45, 0.9);
      const step1 = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.22, 2.3), graniteMat);
      step1.position.set(0, 0.11, 0.85);
      const step2 = new THREE.Mesh(new THREE.BoxGeometry(5.0, 0.22, 1.45), graniteMat);
      step2.position.set(0, 0.33, 0.45);
      entrance.add(basePlinth, step1, step2);

      // 2. Warm Interior Lobby Glow
      const lobbyMat = new THREE.MeshStandardMaterial({
        color: '#fef3c7',
        emissive: '#fbbf24',
        emissiveIntensity: 0.45,
        roughness: 0.9
      });
      const lobbyBack = new THREE.Mesh(new THREE.BoxGeometry(3.8, 4.1, 0.14), lobbyMat);
      lobbyBack.position.set(0, 2.45, -0.02);
      entrance.add(lobbyBack);

      // 3. White Side Columns + Dark Aluminum Frame
      const leftCol = new THREE.Mesh(new THREE.BoxGeometry(0.42, 4.75, 0.65), wallWhiteMat);
      leftCol.position.set(-2.22, 2.55, 0.15);
      const rightCol = new THREE.Mesh(new THREE.BoxGeometry(0.42, 4.75, 0.65), wallWhiteMat);
      rightCol.position.set(2.22, 2.55, 0.15);

      const leftMullion = new THREE.Mesh(new THREE.BoxGeometry(0.14, 4.3, 0.28), metalMat);
      leftMullion.position.set(-1.94, 2.45, 0.15);
      const rightMullion = new THREE.Mesh(new THREE.BoxGeometry(0.14, 4.3, 0.28), metalMat);
      rightMullion.position.set(1.94, 2.45, 0.15);
      const topTransom = new THREE.Mesh(new THREE.BoxGeometry(4.02, 0.18, 0.3), metalMat);
      topTransom.position.set(0, 4.55, 0.15);
      entrance.add(leftCol, rightCol, leftMullion, rightMullion, topTransom);

      // 4. Tinted Blue-Glass Double Doors (slightly open)
      const glassMat = new THREE.MeshStandardMaterial({
        color: '#1e3a5f',
        emissive: '#38bdf8',
        emissiveIntensity: 0.12,
        metalness: 0.35,
        roughness: 0.08,
        transparent: true,
        opacity: 0.68
      });
      const leftDoor = new THREE.Mesh(new THREE.BoxGeometry(1.55, 3.95, 0.08), glassMat);
      leftDoor.position.set(-1.28, 2.38, 0.45);
      leftDoor.rotation.y = 0.42;
      const rightDoor = new THREE.Mesh(new THREE.BoxGeometry(1.55, 3.95, 0.08), glassMat);
      rightDoor.position.set(1.28, 2.38, 0.45);
      rightDoor.rotation.y = -0.42;
      entrance.add(leftDoor, rightDoor);

      // Brushed Steel Door Handles
      const handleMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.9, roughness: 0.15 });
      const hLeft = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.95, 8), handleMat);
      hLeft.position.set(-0.68, 2.25, 0.78);
      const hRight = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.95, 8), handleMat);
      hRight.position.set(0.68, 2.25, 0.78);
      entrance.add(hLeft, hRight);

      // 5. Cantilevered Glass & Aluminum Canopy Roof
      const canopyFrame = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.16, 2.2), metalMat);
      canopyFrame.position.set(0, 4.92, 1.0);
      const canopyGlass = new THREE.Mesh(
        new THREE.BoxGeometry(5.2, 0.06, 1.85),
        new THREE.MeshStandardMaterial({
          color: '#38bdf8',
          metalness: 0.2,
          roughness: 0.1,
          transparent: true,
          opacity: 0.35
        })
      );
      canopyGlass.position.set(0, 5.02, 1.0);

      const glowMat = new THREE.MeshStandardMaterial({
        color: '#e2e8f0',
        emissive: '#fef08a',
        emissiveIntensity: 0.6
      });
      const glowStrip = new THREE.Mesh(new THREE.BoxGeometry(5.3, 0.07, 0.08), glowMat);
      glowStrip.position.set(0, 4.86, 2.1);
      entrance.add(canopyFrame, canopyGlass, glowStrip);

      // 6. Building Name Signboard mounted right on top of the canopy facing outward
      const signBack = new THREE.Mesh(new THREE.BoxGeometry(5.45, 1.1, 0.16), metalMat);
      signBack.position.set(0, 5.56, 1.98);
      const signTex = createSignTexture(buildingName);
      const signFaceMat = new THREE.MeshStandardMaterial({
        map: signTex,
        emissive: '#ffffff',
        emissiveMap: signTex,
        emissiveIntensity: 0.55,
        roughness: 0.35
      });
      const signFace = new THREE.Mesh(new THREE.PlaneGeometry(5.32, 1.0), signFaceMat);
      signFace.position.set(0, 5.56, 2.07);
      entrance.add(signBack, signFace);

      // 7. Mini Architectural Planter Pots
      const potMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.75 });
      const bushMat = new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.85 });
      [-2.65, 2.65].forEach((px) => {
        const pot = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.65, 0.65), potMat);
        pot.position.set(px, 0.52, 1.35);
        const bush = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 10), bushMat);
        bush.position.set(px, 1.02, 1.35);
        entrance.add(pot, bush);
      });

      // 8. Subtle Ground Beacon Ring
      const ringMat = new THREE.MeshBasicMaterial({
        color: '#22d3ee',
        transparent: true,
        opacity: 0.75,
        side: THREE.DoubleSide
      });
      const floorRing = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.35, 28), ringMat);
      floorRing.rotation.x = -Math.PI / 2;
      floorRing.position.set(0, 0.25, 2.45);
      floorRing.visible = false;
      entrance.add(floorRing);

      entrance.position.copy(doorPos);
      entrance.lookAt(doorPos.clone().add(outwardNormal));
      entrance.userData = { glowMat, glassMat, floorRing, ringMat, signFaceMat, buildingName: formatBuildingLabel(buildingName) };

      return entrance;
    }

    function updateEntranceSignLabel(entranceGroup, buildingName) {
      if (!entranceGroup || !entranceGroup.userData || !buildingName) return;
      const formatted = formatBuildingLabel(buildingName);
      if (entranceGroup.userData.buildingName === formatted) return;
      const { signFaceMat } = entranceGroup.userData;
      if (signFaceMat) {
        if (signFaceMat.map) signFaceMat.map.dispose();
        const newTex = createSignTexture(formatted);
        signFaceMat.map = newTex;
        signFaceMat.emissiveMap = newTex;
        signFaceMat.needsUpdate = true;
        entranceGroup.userData.buildingName = formatted;
      }
    }

    function setEntranceAccent(entranceGroup, activeHex = null) {
      if (!entranceGroup || !entranceGroup.userData) return;
      const { glowMat, glassMat, floorRing, ringMat } = entranceGroup.userData;

      if (!activeHex) {
        if (glowMat) {
          glowMat.color.set('#e2e8f0');
          glowMat.emissive.set('#fef08a');
          glowMat.emissiveIntensity = 0.6;
        }
        if (glassMat) {
          glassMat.emissive.set('#38bdf8');
          glassMat.emissiveIntensity = 0.12;
        }
        if (floorRing) floorRing.visible = false;
      } else {
        if (glowMat) {
          glowMat.color.set(activeHex);
          glowMat.emissive.set(activeHex);
          glowMat.emissiveIntensity = 2.4;
        }
        if (glassMat) {
          glassMat.emissive.set(activeHex);
          glassMat.emissiveIntensity = 0.4;
        }
        if (floorRing && ringMat) {
          ringMat.color.set(activeHex);
          floorRing.visible = true;
        }
      }
    }

    function ensurePermanentEntrance(doorPos, outwardNormal, buildingName = 'ENTRANCE', minSpacing = 12.0) {
      initEntrancesGroup();
      for (const item of placedEntrances) {
        if (item.pos.distanceTo(doorPos) < minSpacing) {
          if (buildingName && buildingName !== 'ENTRANCE') {
            updateEntranceSignLabel(item.group, buildingName);
          }
          return item.group;
        }
      }
      const door = createBuildingEntrance(doorPos, outwardNormal, buildingName);
      permanentEntrancesGroup.add(door);
      placedEntrances.push({ group: door, pos: doorPos.clone() });
      return door;
    }

    function getOutwardRoadPath(bId, firstNbId, maxHops = 10) {
      const bNode = graphNodes.get(bId);
      const firstNode = graphNodes.get(firstNbId);
      if (!bNode || !firstNode) return [];

      const path = [
        bNode.pos.clone().add(new THREE.Vector3(0, 0.9, 0)),
        firstNode.pos.clone().add(new THREE.Vector3(0, 0.9, 0))
      ];
      const visited = new Set([bId, firstNbId]);
      let currId = firstNbId;

      for (let i = 0; i < maxHops; i++) {
        const currNode = graphNodes.get(currId);
        if (!currNode) break;
        if (currNode.pos.distanceTo(bNode.pos) > 35) break;

        let bestNext = null;
        let bestDist = currNode.pos.distanceTo(bNode.pos);
        currNode.neighbors.forEach((_, nextId) => {
          if (visited.has(nextId) || buildingIdSet.has(nextId)) return;
          const nextNode = graphNodes.get(nextId);
          if (!nextNode) return;
          const d = nextNode.pos.distanceTo(bNode.pos);
          if (d > bestDist) {
            bestDist = d;
            bestNext = nextId;
          }
        });

        if (!bestNext) break;
        visited.add(bestNext);
        path.push(graphNodes.get(bestNext).pos.clone().add(new THREE.Vector3(0, 0.9, 0)));
        currId = bestNext;
      }
      return path;
    }

    // Place sleek permanent entrances with building name signboards on all campus buildings
    function buildAllCampusEntrances() {
      if (typeof graphNodes === 'undefined' || !graphNodes || graphNodes.size === 0) return;
      const selectEl = document.getElementById('start-select');
      if (!selectEl || selectEl.options.length === 0) return;

      enhanceCampusGraph();
      if (entrancesBuiltForNodeCount === graphNodes.size && placedEntrances.length > 0) return;

      initEntrancesGroup();
      while (permanentEntrancesGroup.children.length) {
        permanentEntrancesGroup.remove(permanentEntrancesGroup.children[0]);
      }
      placedEntrances.length = 0;

      const wallMeshes = getBuildingMeshes();
      if (wallMeshes.length === 0) return;

      const skipOutdoor = /main.?entrance|football|basketball|court|ground/i;

      for (const opt of selectEl.options) {
        const bId = opt.value;
        const label = opt.textContent || bId;
        if (!bId || skipOutdoor.test(label) || skipOutdoor.test(bId)) continue;

        const bNode = graphNodes.get(bId);
        if (!bNode || !bNode.neighbors) continue;

        bNode.neighbors.forEach((_, nbId) => {
          if (buildingIdSet.has(nbId)) return;
          const outPath = getOutwardRoadPath(bId, nbId, 10);
          if (outPath.length < 2) return;
          const info = findOuterWallPoint(outPath, true, wallMeshes);
          if (info.found) {
            ensurePermanentEntrance(info.doorPos, info.normal, label, 15.0);
          }
        });
      }

      entrancesBuiltForNodeCount = graphNodes.size;
      setupWalkStopFaceGate();
    }

    setInterval(() => {
      if (typeof graphNodes !== 'undefined' && graphNodes && graphNodes.size > 0) {
        if (graphNodes.size !== graphEnhancedForNodeCount) enhanceCampusGraph();
        if (graphNodes.size !== entrancesBuiltForNodeCount) buildAllCampusEntrances();
      }
      setupWalkStopFaceGate();
    }, 1000);

    // 3. DIJKSTRA SHORTEST PATH ALGORITHM
    function computeDijkstraRoute() {
      while (routeGroup.children.length) routeGroup.remove(routeGroup.children[0]);
      routeCurve = null;
      activeEndGate = null;
      walkMonitorActive = false;
      if (typeof setWalkRoutePoints === 'function') setWalkRoutePoints(null);

      enhanceCampusGraph();
      buildAllCampusEntrances();
      placedEntrances.forEach((item) => setEntranceAccent(item.group, null));

      const startSel = document.getElementById('start-select');
      const endSel = document.getElementById('end-select');
      const startId = startSel.value;
      const endId = endSel.value;
      if (!startId || !endId || startId === endId) return;

      const startLabel = startSel.options[startSel.selectedIndex]?.textContent || startId;
      const endLabel = endSel.options[endSel.selectedIndex]?.textContent || endId;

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
          // Never shortcut through an intermediate building
          if (buildingIdSet.has(nextId) && nextId !== endId) return;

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
        const wallMeshes = getBuildingMeshes();
        const startInfo = findOuterWallPoint(pts, true, wallMeshes);
        const endInfo = findOuterWallPoint(pts, false, wallMeshes);

        let trimmedPts = [];
        if (startInfo.keepIdx <= endInfo.keepIdx) {
          trimmedPts.push(startInfo.routeStop);
          for (let i = startInfo.keepIdx; i <= endInfo.keepIdx; i++) {
            trimmedPts.push(pts[i]);
          }
          trimmedPts.push(endInfo.routeStop);
        } else {
          trimmedPts = [startInfo.routeStop, endInfo.routeStop];
        }

        const cleanPts = [trimmedPts[0]];
        for (let i = 1; i < trimmedPts.length; i++) {
          if (trimmedPts[i].distanceTo(cleanPts[cleanPts.length - 1]) > 0.3) {
            cleanPts.push(trimmedPts[i]);
          }
        }
        if (cleanPts.length < 2) cleanPts.push(endInfo.routeStop.clone());

        routeCurve = new THREE.CatmullRomCurve3(cleanPts, false, 'catmullrom', 0.15);

        // Build dedicated Walk Route points that approach & stop straight in front of the destination gate
        let walkPts = cleanPts;
        if (endInfo.found) {
          activeEndGate = { doorPos: endInfo.doorPos.clone(), normal: endInfo.normal.clone() };
          const frontApproach = endInfo.doorPos.clone()
            .addScaledVector(endInfo.normal, 12.0)
            .add(new THREE.Vector3(0, 0.75, 0));
          const frontStop = endInfo.doorPos.clone()
            .addScaledVector(endInfo.normal, 9.0)
            .add(new THREE.Vector3(0, 0.75, 0));

          walkPts = cleanPts.filter((p, idx) => idx === 0 || p.distanceTo(endInfo.doorPos) > 10.5);
          if (walkPts[walkPts.length - 1].distanceTo(frontApproach) > 1.0) walkPts.push(frontApproach);
          walkPts.push(frontStop);
        }

        if (typeof setWalkRoutePoints === 'function') setWalkRoutePoints(walkPts);
        setupWalkStopFaceGate();

        // Sleek glowing cyan route line
        const tubeGeo = new THREE.TubeGeometry(routeCurve, Math.max(64, cleanPts.length * 14), 0.55, 10, false);
        const tubeMat = new THREE.MeshStandardMaterial({
          color: '#0ea5e9',
          emissive: '#38bdf8',
          emissiveIntensity: 1.9,
          roughness: 0.25
        });
        routeGroup.add(new THREE.Mesh(tubeGeo, tubeMat));

        routePulseMesh = new THREE.Mesh(
          new THREE.SphereGeometry(1.3, 16, 16),
          new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#38bdf8', emissiveIntensity: 3.5 })
        );
        routeGroup.add(routePulseMesh);

        // Highlight active Start (Emerald) & Destination (Cyan) doors with building names
        if (startInfo.found) {
          const startDoor = ensurePermanentEntrance(startInfo.doorPos, startInfo.normal, startLabel, 10.0);
          setEntranceAccent(startDoor, '#10b981');
        }
        if (endInfo.found) {
          const endDoor = ensurePermanentEntrance(endInfo.doorPos, endInfo.normal, endLabel, 10.0);
          setEntranceAccent(endDoor, '#22d3ee');
        }

        // Compute real door-to-door route distance in meters
        let realMeters = 0;
        for (let i = 1; i < cleanPts.length; i++) {
          realMeters += cleanPts[i].distanceTo(cleanPts[i - 1]);
        }
        const meters = Math.max(1, Math.round(realMeters));

        document.getElementById('stat-dist').textContent = `${meters} m`;
        document.getElementById('stat-time').textContent = `${Math.max(1, Math.round(meters / 75))} min`;
        document.getElementById('stat-nodes').textContent = `${visited.size}`;
        document.getElementById('route-stats').classList.remove('hidden');
      }
    }

    // Remove missing Hostel_Rec_Court_1 & rename Hostel_Rec_Court_2 -> Hostel_Rec_Court_1
    (function setupHostelRecCourtFix() {
      const style = document.createElement('style');
      style.textContent = '[data-hidden-court1="1"] { display: none !important; }';
      document.head.appendChild(style);

      let fixing = false;

      function applyCourtFix() {
        if (fixing) return;
        fixing = true;
        try {
          ['start-select', 'end-select'].forEach((id) => {
            const sel = document.getElementById(id);
            if (!sel) return;
            Array.from(sel.options).forEach((opt) => {
              const txt = (opt.textContent || '').trim();
              if (txt === 'Hostel_Rec_Court_2' || txt === 'Hostel Rec Court 2') {
                opt.textContent = txt.includes('_') ? 'Hostel_Rec_Court_1' : 'Hostel Rec Court 1';
                opt.dataset.renamedCourt2 = '1';
              } else if (
                (txt === 'Hostel_Rec_Court_1' || txt === 'Hostel Rec Court 1') &&
                opt.dataset.renamedCourt2 !== '1'
              ) {
                opt.remove();
              }
            });
          });

          document.querySelectorAll('button, div, span, h1, h2, h3, h4, p').forEach((el) => {
            if (el.children.length > 0) return;
            const txt = (el.textContent || '').trim();

            if (txt === 'Hostel_Rec_Court_2' || txt === 'Hostel Rec Court 2') {
              el.textContent = txt.includes('_') ? 'Hostel_Rec_Court_1' : 'Hostel Rec Court 1';
              el.dataset.renamedCourt2 = '1';
            } else if (txt === 'Hostel_Rec_Court_1' || txt === 'Hostel Rec Court 1') {
              if (el.dataset.renamedCourt2 === '1') return;
              if (el.tagName === 'BUTTON') {
                el.remove();
              } else {
                el.dataset.hiddenCourt1 = '1';
              }
            } else if (el.dataset.renamedCourt2 === '1') {
              delete el.dataset.renamedCourt2;
            }
          });
        } finally {
          fixing = false;
        }
      }

      const observer = new MutationObserver(applyCourtFix);
      observer.observe(document.documentElement, {
        childList: true,
        subtree: true,
        characterData: true
      });

      window.addEventListener('DOMContentLoaded', applyCourtFix);
      setTimeout(applyCourtFix, 500);
      setTimeout(applyCourtFix, 1500);
      applyCourtFix();
    })();