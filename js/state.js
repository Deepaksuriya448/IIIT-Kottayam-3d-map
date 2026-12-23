    // App State
    let buildingsList = [];
    let graphNodes = new Map();
    let routeCurve = null;
    let routePulseMesh = null;
    let showPins = true;
    let isNightMode = false;
    let camAnimTarget = null;
    let camAnimPos = null;

    function showToast(msg) {
      const t = document.getElementById('toast');
      t.textContent = msg;
      t.style.opacity = '1';
      clearTimeout(window._toastTimer);
      window._toastTimer = setTimeout(() => { t.style.opacity = '0'; }, 3200);
    }

