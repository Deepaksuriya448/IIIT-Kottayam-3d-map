    // 1. THREE.JS SCENE SETUP
    const container = document.getElementById('canvas-container');
    const pinContainer = document.getElementById('pin-container');
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#bae6fd');  
    scene.fog = new THREE.Fog('#e0f2fe', 500, 1600);

    const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 1, 3500);
    camera.position.set(220, 180, 240);

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const controls = new THREE.OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.maxPolarAngle = Math.PI / 2.08;
    controls.minDistance = 15;
    controls.maxDistance = 1100;

    // Lights
    const ambientLight = new THREE.AmbientLight('#ffffff', 0.75);
    scene.add(ambientLight);

    const sunLight = new THREE.DirectionalLight('#fffbeb', 1.6);
    sunLight.position.set(220, 320, 160);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(2048, 2048);
    sunLight.shadow.camera.near = 10;
    sunLight.shadow.camera.far = 1200;
    const d = 400;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    scene.add(sunLight);

    // Groups
    const campusGroup = new THREE.Group();
    const decorGroup = new THREE.Group();
    decorGroup.visible = false; // Decorations default to OFF on load
    const routeGroup = new THREE.Group();
    scene.add(campusGroup, decorGroup, routeGroup);
