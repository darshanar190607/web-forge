// RestByte™ - Live Digital Twin Application Logic

// ==========================================
// 1. STATE MANAGEMENT & PRE-POPULATION
// ==========================================

const ROWS = ['A', 'B', 'C', 'D', 'E', 'F'];
const COLS = 20; // Total 6 * 20 = 120 seats
let seats = {};
let selectedSeatId = null;
let currentFilter = 'all';
let searchQuery = '';
let spotlightOpacity = 0.10; // Default backlight opacity (addressed: reduced backlight)
let spotlightStyle = 'laser'; // 'laser', 'shaft', or 'off'

let isInteractive = false;
const sceneCameraStates = [
    { cam: { x: 35, y: 28, z: 45 }, target: { x: -8, y: 0, z: 5 } }, // s1 - Hero
    { cam: { x: 0, y: 48, z: 62 }, target: { x: 0, y: 0, z: 0 } },  // s2 - Identity
    { cam: { x: -6.4, y: 4.85, z: 5.25 }, target: { x: -10.4, y: 0.85, z: -4.75 } }, // s3 - QR Focus (C7)
    { cam: { x: -0.8, y: 5.85, z: 35.75 }, target: { x: -6.8, y: 0.85, z: 23.75 } },  // s4 - Away Focus (F8)
    { cam: { x: -19.8, y: 4.85, z: -5.25 }, target: { x: -24.8, y: 0.85, z: -14.25 } }, // s5 - Reclaim Focus (B3)
    { cam: { x: 0, y: 65, z: 12 }, target: { x: 0, y: 0, z: 0 } }, // s6 - Heatmap (top down)
    { cam: { x: -42, y: 36, z: 32 }, target: { x: 8, y: 0, z: -8 } }, // s7 - Predictive AI
    { cam: { x: 35, y: 25, z: 45 }, target: { x: 0, y: 0, z: 0 } } // s8 - Impact
];


const STUDENT_NAMES = [
    "A. Okafor", "K. Patel", "J. Doe", "M. Lopez", "S. Chen", 
    "H. Tanaka", "E. Dubois", "R. Mwangi", "L. Rossi", "B. Nielsen",
    "A. Petrov", "I. Al-Farsi", "O. Ben-David", "C. Martinez", "Y. Kim"
];

// Initialize 120 seats
function initSeatState() {
    for (let r of ROWS) {
        for (let c = 1; c <= COLS; c++) {
            const id = `${r}${c}`;
            
            // Randomly pre-populate statuses: 65% Available, 25% Occupied, 10% Away
            let rand = Math.random();
            let status = 'available';
            let occupant = 'Unoccupied';
            let checkinTime = '—';
            let timerValue = null;
            
            if (rand > 0.75) {
                status = 'occupied';
                occupant = STUDENT_NAMES[Math.floor(Math.random() * STUDENT_NAMES.length)];
                checkinTime = getRandomTimeAgo(1, 4);
            } else if (rand > 0.65) {
                status = 'away';
                occupant = STUDENT_NAMES[Math.floor(Math.random() * STUDENT_NAMES.length)];
                checkinTime = getRandomTimeAgo(2, 5);
                timerValue = Math.floor(Math.random() * 20) + 10; // 10 to 30 simulated seconds left
            }
            
            seats[id] = {
                id: id,
                row: r,
                col: c,
                status: status,
                occupant: occupant,
                checkinTime: checkinTime,
                timer: timerValue
            };
        }
    }
}

function getRandomTimeAgo(minHours, maxHours) {
    const d = new Date();
    d.setMinutes(d.getMinutes() - (Math.floor(Math.random() * (maxHours * 60 - minHours * 60)) + minHours * 60));
    return d.toTimeString().split(' ')[0];
}

// ==========================================
// 2. THREE.JS 3D SCENE SETUP
// ==========================================

let scene, camera, renderer, controls;
let deskGroups = {}; // Maps seatId -> THREE.Group
let raycaster = new THREE.Raycaster();
let mouse = new THREE.Vector2();
let hoveredSeatId = null;

// Materials dictionary to easily update status changes
const statusColors = {
    available: 0x00ffd4, // Teal
    occupied: 0xff3b30,  // Crimson
    away: 0xffb347       // Amber
};

// Desktop layout geometry constants
const TABLE_WIDTH = 1.8;
const TABLE_DEPTH = 1.2;
const TABLE_HEIGHT = 0.85;

function init3DScene() {
    const container = document.querySelector('.canvas-wrapper');
    const canvas = document.getElementById('three-canvas');
    
    // Scene
    scene.background = new THREE.Color(0x06070a);
    scene.fog = new THREE.Fog(0x06070a, 35, 140);
    
    // Camera
    camera = new THREE.PerspectiveCamera(45, container.clientWidth / container.clientHeight, 0.1, 1000);
    resetCameraPosition();
    
    // Renderer
    renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true });
    renderer.setPixelRatio(window.devicePixelRatio);
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    
    // Orbit Controls
    controls = new THREE.OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.05;
    controls.maxPolarAngle = Math.PI / 2.1; // Limit panning below ground
    controls.minDistance = 10;
    controls.maxDistance = 120;
    controls.target.set(0, 0, 0);
    
    // Lights
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.55);
    scene.add(ambientLight);
    
    const dirLight = new THREE.DirectionalLight(0xffffff, 1.1);
    dirLight.position.set(30, 50, 30);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.width = 2048;
    dirLight.shadow.mapSize.height = 2048;
    dirLight.shadow.bias = -0.0001;
    scene.add(dirLight);
    
    const subtleBlueLight = new THREE.DirectionalLight(0x0088ff, 0.4);
    subtleBlueLight.position.set(-20, 10, -20);
    scene.add(subtleBlueLight);
    
    // Floor Grid & Base
    const gridHelper = new THREE.GridHelper(150, 75, 0x00ffd4, 0x1f2230);
    gridHelper.position.y = -0.01;
    scene.add(gridHelper);
    
    const floorGeo = new THREE.PlaneGeometry(200, 200);
    const floorMat = new THREE.MeshStandardMaterial({
        color: 0x050608,
        roughness: 0.95,
        metalness: 0.1
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.02;
    floor.receiveShadow = true;
    scene.add(floor);
    
    // Build Library Desks
    buildLibraryFloorPlan();
    
    // Event listeners
    window.addEventListener('resize', onWindowResize);
    canvas.addEventListener('mousemove', onMouseMove);
    canvas.addEventListener('click', onCanvasClick);
    
    // Start loop
    animate();
}

function resetCameraPosition() {
    camera.position.set(0, 48, 62);
    if (controls) {
        controls.target.set(0, 0, 0);
        controls.update();
    }
}

// Build desks in rows A-F, columns 1-20
function buildLibraryFloorPlan() {
    // Layout configuration
    // Space along Z: Rows A to F
    // Space along X: Columns 1 to 20
    const rowSpacing = 9.5;
    const colSpacing = 3.6;
    
    ROWS.forEach((row, rIdx) => {
        const zPos = (rIdx - (ROWS.length - 1) / 2) * rowSpacing;
        
        for (let col = 1; col <= COLS; col++) {
            const seatId = `${row}${col}`;
            
            // X-spacing with block groups (desks paired together, with walkways in between)
            // Groups of 4 desks, then a gap
            const colGroup = Math.floor((col - 1) / 4);
            const intraGroupIdx = (col - 1) % 4;
            // walkway adds additional offset
            const xOffset = colGroup * 2.2;
            const xPos = (col - 1 - (COLS - 1) / 2) * colSpacing + xOffset;
            
            // Create 3D Desk Group
            const deskGroup = createDeskMesh(seatId);
            deskGroup.position.set(xPos, 0, zPos);
            scene.add(deskGroup);
            
            deskGroups[seatId] = deskGroup;
        }
    });
}

function createDeskMesh(seatId) {
    const group = new THREE.Group();
    group.name = seatId;
    group.userData = { seatId: seatId };
    
    const seatState = seats[seatId];
    const color = statusColors[seatState.status];
    
    // 1. Table Top (Sleek light gray high-contrast architectural box)
    const tableTopGeo = new THREE.BoxGeometry(TABLE_WIDTH, 0.08, TABLE_DEPTH);
    const tableTopMat = new THREE.MeshStandardMaterial({
        color: 0xf1f5f9, // Matte light slate
        roughness: 0.3,
        metalness: 0.1
    });
    const tableTop = new THREE.Mesh(tableTopGeo, tableTopMat);
    tableTop.position.y = TABLE_HEIGHT;
    tableTop.castShadow = true;
    tableTop.receiveShadow = true;
    group.add(tableTop);
    
    // Table Legs (Sleek chrome/anodized aluminum frame)
    const legGeo = new THREE.BoxGeometry(0.06, TABLE_HEIGHT, 0.06);
    const legMat = new THREE.MeshStandardMaterial({
        color: 0x94a3b8, // silver metal steel
        roughness: 0.2,
        metalness: 0.8
    });
    
    const legPositions = [
        [-TABLE_WIDTH/2 + 0.06, TABLE_HEIGHT/2, -TABLE_DEPTH/2 + 0.06],
        [TABLE_WIDTH/2 - 0.06, TABLE_HEIGHT/2, -TABLE_DEPTH/2 + 0.06],
        [-TABLE_WIDTH/2 + 0.06, TABLE_HEIGHT/2, TABLE_DEPTH/2 - 0.06],
        [TABLE_WIDTH/2 - 0.06, TABLE_HEIGHT/2, TABLE_DEPTH/2 - 0.06]
    ];
    
    legPositions.forEach(pos => {
        const leg = new THREE.Mesh(legGeo, legMat);
        leg.position.set(pos[0], pos[1], pos[2]);
        leg.castShadow = true;
        group.add(leg);
    });
    
    // 2. Chair Mesh (Simplified clean layout chair)
    const chairGroup = new THREE.Group();
    
    const chairSeatGeo = new THREE.BoxGeometry(0.7, 0.05, 0.7);
    const chairSeatMat = new THREE.MeshStandardMaterial({
        color: 0xa0aec0, // modern gray cushion
        roughness: 0.6,
        metalness: 0.1
    });
    const chairSeat = new THREE.Mesh(chairSeatGeo, chairSeatMat);
    chairSeat.position.y = TABLE_HEIGHT * 0.6;
    chairSeat.castShadow = true;
    chairGroup.add(chairSeat);
    
    const chairBackGeo = new THREE.BoxGeometry(0.7, 0.6, 0.05);
    const chairBack = new THREE.Mesh(chairBackGeo, chairSeatMat);
    chairBack.position.set(0, TABLE_HEIGHT * 0.9, 0.32);
    chairBack.castShadow = true;
    chairGroup.add(chairBack);
    
    const chairLegGeo = new THREE.BoxGeometry(0.04, TABLE_HEIGHT * 0.6, 0.04);
    const chairLegMat = new THREE.MeshStandardMaterial({
        color: 0x94a3b8, // silver metal legs
        roughness: 0.2,
        metalness: 0.8
    });
    const chairLegOffsets = [
        [-0.3, TABLE_HEIGHT * 0.3, -0.3],
        [0.3, TABLE_HEIGHT * 0.3, -0.3],
        [-0.3, TABLE_HEIGHT * 0.3, 0.3],
        [0.3, TABLE_HEIGHT * 0.3, 0.3]
    ];
    chairLegOffsets.forEach(offset => {
        const leg = new THREE.Mesh(chairLegGeo, chairLegMat);
        leg.position.set(offset[0], offset[1], offset[2]);
        leg.castShadow = true;
        chairGroup.add(leg);
    });
    
    // Position chair behind the desk
    chairGroup.position.z = TABLE_DEPTH / 2 + 0.3;
    group.add(chairGroup);
    
    // 3. Laptop representing active workspace
    const laptopGroup = new THREE.Group();
    const baseGeo = new THREE.BoxGeometry(0.5, 0.02, 0.35);
    const metalMat = new THREE.MeshStandardMaterial({ color: 0x5e6370, metalness: 0.8, roughness: 0.3 });
    const laptopBase = new THREE.Mesh(baseGeo, metalMat);
    laptopBase.position.y = TABLE_HEIGHT + 0.01;
    laptopBase.castShadow = true;
    laptopGroup.add(laptopBase);
    
    const screenGeo = new THREE.BoxGeometry(0.5, 0.35, 0.02);
    const laptopScreen = new THREE.Mesh(screenGeo, metalMat);
    // Angle screen slightly open
    laptopScreen.position.set(0, TABLE_HEIGHT + 0.17, -0.15);
    laptopScreen.rotation.x = -Math.PI / 12;
    laptopScreen.castShadow = true;
    laptopGroup.add(laptopScreen);
    
    // Glowing keyboard / screen mesh (matches desk state color)
    const screenGlowGeo = new THREE.PlaneGeometry(0.46, 0.31);
    const screenGlowMat = new THREE.MeshBasicMaterial({
        color: color,
        transparent: true,
        opacity: seatState.status === 'available' ? 0.05 : 0.8 // Dim screen if available
    });
    const screenGlow = new THREE.Mesh(screenGlowGeo, screenGlowMat);
    screenGlow.position.set(0, TABLE_HEIGHT + 0.18, -0.138);
    screenGlow.rotation.x = -Math.PI / 12;
    laptopGroup.add(screenGlow);
    group.userData.screenGlow = screenGlow; // Reference to update
    
    group.add(laptopGroup);
    
    // 4. Floor Laser Indicator Ring (Holographic base ring outline)
    const ringGeo = new THREE.RingGeometry(1.0, 1.15, 32);
    const ringMat = new THREE.MeshBasicMaterial({
        color: color,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.02; // Just above ground
    group.add(ring);
    group.userData.laserRing = ring; // Reference to update
    
    // 4.5. Desk Edge LED Strip (thin glowing wire at the back edge)
    const ledGeo = new THREE.BoxGeometry(TABLE_WIDTH - 0.1, 0.015, 0.015);
    const ledMat = new THREE.MeshBasicMaterial({
        color: color,
        transparent: true,
        opacity: 0.9
    });
    const ledStrip = new THREE.Mesh(ledGeo, ledMat);
    ledStrip.position.set(0, TABLE_HEIGHT + 0.045, -TABLE_DEPTH/2 + 0.02);
    group.add(ledStrip);
    group.userData.ledStrip = ledStrip;
    
    // 5. Spotlight Column (Backlight) - Tapered and highly translucent
    const cylHeight = 12.0;
    const cylGeo = new THREE.CylinderGeometry(0.02, 0.6, cylHeight, 32, 1, true); // tapered cylinder
    const cylMat = new THREE.MeshBasicMaterial({
        color: color,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.06, // soft glow
        depthWrite: false
    });
    const spotlight = new THREE.Mesh(cylGeo, cylMat);
    spotlight.position.y = cylHeight / 2 + 0.02;
    
    // Hide spotlight if style starts off or laser rings only
    if (spotlightStyle === 'off' || spotlightStyle === 'laser') {
        spotlight.visible = false;
    }
    
    group.add(spotlight);
    group.userData.spotlight = spotlight; // Reference to update
    
    return group;
}

// Update a desk's meshes based on its status
function updateDeskVisual(seatId) {
    const group = deskGroups[seatId];
    if (!group) return;
    
    const seatState = seats[seatId];
    const color = statusColors[seatState.status];
    
    // Update Ring Color & Visibility
    if (group.userData.laserRing) {
        group.userData.laserRing.material.color.setHex(color);
        group.userData.laserRing.material.opacity = (spotlightStyle === 'off') ? 0.15 : 0.85;
    }
    
    // Update LED Strip Color
    if (group.userData.ledStrip) {
        group.userData.ledStrip.material.color.setHex(color);
    }
    
    // Update Spotlight Color & Visibility
    if (group.userData.spotlight) {
        group.userData.spotlight.material.color.setHex(color);
        group.userData.spotlight.material.opacity = 0.06;
        
        if (spotlightStyle === 'shaft' && isDeskVisibleByFilter(seatId)) {
            group.userData.spotlight.visible = true;
        } else {
            group.userData.spotlight.visible = false;
        }
    }
    
    // Update Laptop screen glow
    if (group.userData.screenGlow) {
        group.userData.screenGlow.material.color.setHex(color);
        group.userData.screenGlow.material.opacity = seatState.status === 'available' ? 0.05 : 0.8;
    }
}

// Check if a desk matches search and status filters
function isDeskVisibleByFilter(seatId) {
    const seatState = seats[seatId];
    
    // Status Filter match
    if (currentFilter !== 'all' && seatState.status !== currentFilter) {
        return false;
    }
    
    // Search Query match
    if (searchQuery.trim() !== '') {
        const query = searchQuery.toLowerCase().trim();
        const idMatches = seatState.id.toLowerCase().includes(query);
        const nameMatches = seatState.occupant && seatState.occupant.toLowerCase().includes(query);
        if (!idMatches && !nameMatches) {
            return false;
        }
    }
    
    return true;
}

// Apply dimming / highlight to all desks based on filters
function applyFiltersAndSearch() {
    let desksShown = 0;
    
    Object.keys(deskGroups).forEach(seatId => {
        const group = deskGroups[seatId];
        const matches = isDeskVisibleByFilter(seatId);
        
        if (matches) {
            desksShown++;
            // Normal styling
            group.traverse(child => {
                if (child.material && child !== group.userData.spotlight) {
                    child.material.transparent = false;
                    child.material.opacity = 1.0;
                }
            });
            
            // Restore special components
            if (group.userData.laserRing) {
                group.userData.laserRing.material.transparent = true;
                group.userData.laserRing.material.opacity = (spotlightStyle === 'off') ? 0.15 : 0.8;
            }
            if (group.userData.screenGlow) {
                group.userData.screenGlow.material.transparent = true;
                const statusVal = seats[seatId].status;
                group.userData.screenGlow.material.opacity = statusVal === 'available' ? 0.05 : 0.8;
            }
            
            // Update spotlight
            if (group.userData.spotlight) {
                group.userData.spotlight.material.opacity = spotlightOpacity;
                group.userData.spotlight.visible = (spotlightStyle === 'shaft');
            }
        } else {
            // Dim styling
            group.traverse(child => {
                if (child.material) {
                    child.material.transparent = true;
                    child.material.opacity = 0.12; // High transparency for excluded desks
                }
            });
            if (group.userData.spotlight) {
                group.userData.spotlight.visible = false;
            }
        }
    });
    
    // Update HUD indicator
    document.getElementById('hud-desks-shown').innerText = `${desksShown} / 120`;
}

// Animate loop
function animate() {
    requestAnimationFrame(animate);
    
    // In Story Mode, if we are near the bottom (the final scene 8), do a slow automatic rotation
    if (!isInteractive && window.scrollY >= (document.documentElement.scrollHeight - window.innerHeight - 15)) {
        const time = performance.now() * 0.0003;
        const radius = 60;
        camera.position.x = Math.sin(time) * radius;
        camera.position.z = Math.cos(time) * radius;
        camera.position.y = 25 + Math.sin(time * 0.5) * 5;
        controls.target.set(0, 0, 0);
    }
    
    // Update Orbit Controls
    if (controls) controls.update();
    
    // Slow hover bounce animations for laptop screen lights or general ambient details
    const timeVal = performance.now() * 0.003;
    Object.keys(deskGroups).forEach(seatId => {
        const group = deskGroups[seatId];
        // Subtle hover state scaling on laser base rings to feel alive
        if (group.userData.laserRing && seats[seatId].status === 'away') {
            const scale = 1.0 + Math.sin(timeVal * 2) * 0.03;
            group.userData.laserRing.scale.set(scale, scale, 1.0);
        } else if (group.userData.laserRing) {
            group.userData.laserRing.scale.set(1.0, 1.0, 1.0);
        }
    });
    
    renderer.render(scene, camera);
}

// Raycaster check for mouse hovering
function onMouseMove(event) {
    if (!isInteractive) return;
    // Calculate mouse position in normalized device coordinates
    const rect = renderer.domElement.getBoundingClientRect();
    mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    
    raycaster.setFromCamera(mouse, camera);
    
    // Raycast against the desk groups
    const intersects = raycaster.intersectObjects(Object.values(deskGroups), true);
    
    const tooltip = document.getElementById('map-tooltip');
    
    if (intersects.length > 0) {
        // Find topmost group parent representing the desk
        let parent = intersects[0].object.parent;
        while (parent && !parent.userData.seatId) {
            parent = parent.parent;
        }
        
        if (parent && parent.userData.seatId) {
            const seatId = parent.userData.seatId;
            
            // Check if this desk is visible/filtered out
            if (!isDeskVisibleByFilter(seatId)) {
                hideTooltip(tooltip);
                return;
            }
            
            document.body.style.cursor = 'pointer';
            
            if (hoveredSeatId !== seatId) {
                // Remove highlight from previous
                resetHoveredSeat();
                
                hoveredSeatId = seatId;
                
                // Add hover visual highlight (slightly increase base ring glow)
                const group = deskGroups[seatId];
                if (group.userData.laserRing) {
                    group.userData.laserRing.scale.set(1.08, 1.08, 1.0);
                    group.userData.laserRing.material.opacity = 1.0;
                }
            }
            
            // Show / Update Tooltip
            const seatState = seats[seatId];
            document.getElementById('tooltip-seat').innerText = seatState.id;
            
            const tooltipStatus = document.getElementById('tooltip-status');
            tooltipStatus.innerText = seatState.status.toUpperCase();
            
            if (seatState.status === 'available') {
                tooltipStatus.style.color = 'var(--color-teal)';
            } else if (seatState.status === 'occupied') {
                tooltipStatus.style.color = 'var(--color-crimson)';
            } else {
                tooltipStatus.style.color = 'var(--color-amber)';
            }
            
            document.getElementById('tooltip-occupant').innerText = seatState.occupant;
            
            // Position tooltip relative to client bounds
            const offset = 15;
            tooltip.style.left = (event.clientX - rect.left + offset) + 'px';
            tooltip.style.top = (event.clientY - rect.top + offset) + 'px';
            tooltip.style.opacity = '1';
            
            return;
        }
    }
    
    // No intersection
    document.body.style.cursor = 'default';
    resetHoveredSeat();
    hideTooltip(tooltip);
}

function resetHoveredSeat() {
    if (hoveredSeatId) {
        const prevGroup = deskGroups[hoveredSeatId];
        if (prevGroup && prevGroup.userData.laserRing) {
            prevGroup.userData.laserRing.scale.set(1.0, 1.0, 1.0);
            prevGroup.userData.laserRing.material.opacity = (spotlightStyle === 'off') ? 0.15 : 0.8;
        }
        hoveredSeatId = null;
    }
}

function hideTooltip(tooltip) {
    tooltip.style.opacity = '0';
}

// Raycaster check for clicks
function onCanvasClick(event) {
    if (!isInteractive) return;
    const rect = renderer.domElement.getBoundingClientRect();
    mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    
    raycaster.setFromCamera(mouse, camera);
    const intersects = raycaster.intersectObjects(Object.values(deskGroups), true);
    
    if (intersects.length > 0) {
        let parent = intersects[0].object.parent;
        while (parent && !parent.userData.seatId) {
            parent = parent.parent;
        }
        
        if (parent && parent.userData.seatId) {
            const seatId = parent.userData.seatId;
            if (isDeskVisibleByFilter(seatId)) {
                selectSeat(seatId);
                
                // Smooth camera focus
                focusCameraOnSeat(parent.position);
            }
        }
    }
}

function focusCameraOnSeat(pos) {
    // Set controls target to seat coordinates
    const duration = 800; // ms
    const startTarget = controls.target.clone();
    const endTarget = new THREE.Vector3(pos.x, 0, pos.z);
    
    const startCam = camera.position.clone();
    // Offset camera position relative to target
    const endCam = new THREE.Vector3(pos.x, 15, pos.z + 20);
    
    const startTime = performance.now();
    
    function updateFocus() {
        const now = performance.now();
        const elapsed = now - startTime;
        const progress = Math.min(elapsed / duration, 1.0);
        
        // Easing (easeOutCubic)
        const t = 1 - Math.pow(1 - progress, 3);
        
        controls.target.lerpVectors(startTarget, endTarget, t);
        camera.position.lerpVectors(startCam, endCam, t);
        controls.update();
        
        if (progress < 1.0) {
            requestAnimationFrame(updateFocus);
        }
    }
    
    requestAnimationFrame(updateFocus);
}

function onWindowResize() {
    const container = document.querySelector('.canvas-wrapper');
    camera.aspect = container.clientWidth / container.clientHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(container.clientWidth, container.clientHeight);
}

// ==========================================
// 2.5. SCROLL TRANSITIONS & SCENARIO DEMOS
// ==========================================

function updateDynamicCameraStates() {
    if (deskGroups['C7']) {
        const p = deskGroups['C7'].position;
        sceneCameraStates[2] = { cam: { x: p.x + 3.5, y: p.y + 4.5, z: p.z + 8 }, target: { x: p.x, y: p.y + 0.85, z: p.z } };
    }
    if (deskGroups['F8']) {
        const p = deskGroups['F8'].position;
        sceneCameraStates[3] = { cam: { x: p.x + 4.5, y: p.y + 5.0, z: p.z + 9 }, target: { x: p.x, y: p.y + 0.85, z: p.z } };
    }
    if (deskGroups['B3']) {
        const p = deskGroups['B3'].position;
        sceneCameraStates[4] = { cam: { x: p.x + 3.5, y: p.y + 4.5, z: p.z + 8 }, target: { x: p.x, y: p.y + 0.85, z: p.z } };
    }
}

function updateCameraOnScroll() {
    if (isInteractive) return;
    
    const scrollTop = window.scrollY;
    const viewportHeight = window.innerHeight || 1;
    const totalScrollable = document.documentElement.scrollHeight - viewportHeight;
    const scrollFraction = totalScrollable > 0 ? scrollTop / totalScrollable : 0;
    
    // Update scroll progress bar and text in footer
    const scrollPercentText = document.getElementById('scroll-percentage-text');
    const scrollProgressBar = document.getElementById('scroll-progress-bar');
    if (scrollPercentText) {
        scrollPercentText.innerText = `${Math.round(scrollFraction * 100)}%`;
    }
    if (scrollProgressBar) {
        scrollProgressBar.style.width = `${scrollFraction * 100}%`;
    }
    
    // Determine current section index
    const sectionIndex = Math.min(Math.floor(scrollTop / viewportHeight), 7);
    const sectionProgress = (scrollTop % viewportHeight) / viewportHeight;
    
    // Update navigation dots highlighting
    updateActiveSceneDots(sectionIndex);
    
    // Interpolate camera
    const curr = sceneCameraStates[sectionIndex];
    const next = sceneCameraStates[Math.min(sectionIndex + 1, 7)];
    
    if (!curr || !next) return;
    
    const camX = curr.cam.x + (next.cam.x - curr.cam.x) * sectionProgress;
    const camY = curr.cam.y + (next.cam.y - curr.cam.y) * sectionProgress;
    const camZ = curr.cam.z + (next.cam.z - curr.cam.z) * sectionProgress;
    
    const targetX = curr.target.x + (next.target.x - curr.target.x) * sectionProgress;
    const targetY = curr.target.y + (next.target.y - curr.target.y) * sectionProgress;
    const targetZ = curr.target.z + (next.target.z - curr.target.z) * sectionProgress;
    
    camera.position.set(camX, camY, camZ);
    controls.target.set(targetX, targetY, targetZ);
    controls.update();
    
    // Story scenario animations
    if (sectionIndex === 2) {
        pulseSeatDemo('C7', 'occupied', 'A. Okafor');
    } else if (sectionIndex === 3) {
        pulseSeatDemo('F8', 'away', 'K. Patel');
    } else if (sectionIndex === 4) {
        pulseSeatDemo('B3', 'available', 'Unoccupied');
    }
}

function updateActiveSceneDots(activeIdx) {
    const dots = document.querySelectorAll('.scene-dot-container');
    dots.forEach((dot, idx) => {
        const spanNum = dot.querySelector('.scene-num');
        const spanDot = dot.querySelector('.scene-dot');
        if (idx === activeIdx) {
            if (spanNum) {
                spanNum.classList.remove('text-foreground/30');
                spanNum.classList.add('text-teal');
            }
            if (spanDot) {
                spanDot.classList.remove('bg-foreground/20');
                spanDot.classList.add('bg-teal', 'scale-125');
                spanDot.style.boxShadow = '0 0 12px rgba(0,255,212,0.8)';
            }
        } else {
            if (spanNum) {
                spanNum.classList.remove('text-teal');
                spanNum.classList.add('text-foreground/30');
            }
            if (spanDot) {
                spanDot.classList.remove('bg-teal', 'scale-125');
                spanDot.style.boxShadow = 'none';
                spanDot.classList.add('bg-foreground/20');
            }
        }
    });
}

function pulseSeatDemo(seatId, targetStatus, occupant) {
    if (isInteractive) return;
    const seat = seats[seatId];
    if (seat && seat.status !== targetStatus) {
        seat.status = targetStatus;
        seat.occupant = occupant;
        if (targetStatus === 'occupied') {
            seat.checkinTime = '14:02:11';
            seat.timer = null;
        } else if (targetStatus === 'away') {
            seat.checkinTime = '14:00:10';
            seat.timer = 1200; // 20:00 countdown
        } else {
            seat.checkinTime = '—';
            seat.timer = null;
        }
        updateStats();
        updateDeskVisual(seatId);
        if (selectedSeatId === seatId) {
            selectSeat(seatId);
        }
    }
}

// ==========================================
// 3. UI CONSOLE INTERACTION
// ==========================================

function selectSeat(seatId) {
    selectedSeatId = seatId;
    
    // Hide empty visual placeholder
    document.getElementById('seat-details-empty').style.display = 'none';
    
    // Show console detail section
    const activeSection = document.getElementById('seat-details-active');
    activeSection.style.display = 'block';
    
    // Update data labels
    const seatState = seats[seatId];
    document.getElementById('active-seat-id').innerText = seatState.id;
    
    const statusBadge = document.getElementById('active-seat-status');
    statusBadge.className = `seat-status-badge ${seatState.status}`;
    statusBadge.innerText = seatState.status;
    
    document.getElementById('active-seat-occupant').innerText = seatState.occupant;
    document.getElementById('active-seat-grid').innerText = `ROW ${seatState.row} · COL ${seatState.col}`;
    document.getElementById('active-seat-checkin').innerText = seatState.checkinTime;
    
    const timerLabel = document.getElementById('active-seat-timer');
    if (seatState.status === 'away' && seatState.timer !== null) {
        timerLabel.innerText = formatAwayTimer(seatState.timer);
    } else {
        timerLabel.innerText = '—';
    }
    
    // Update actions button visibility
    const checkinBtn = document.getElementById('btn-checkin');
    const awayBtn = document.getElementById('btn-away');
    const reclaimBtn = document.getElementById('btn-reclaim');
    
    if (seatState.status === 'available') {
        checkinBtn.disabled = false;
        checkinBtn.innerText = "Simulate QR Check-In";
        awayBtn.disabled = true;
        reclaimBtn.disabled = true;
    } else if (seatState.status === 'occupied') {
        checkinBtn.disabled = true;
        awayBtn.disabled = false;
        reclaimBtn.disabled = false;
        reclaimBtn.innerText = "Release Seat";
    } else if (seatState.status === 'away') {
        checkinBtn.disabled = true;
        awayBtn.disabled = true;
        reclaimBtn.disabled = false;
        reclaimBtn.innerText = "Reclaim Seat Now";
    }
}

function formatAwayTimer(seconds) {
    const min = Math.floor(seconds / 60);
    const sec = seconds % 60;
    return `${min.toString().padStart(2, '0')}:${sec.toString().padStart(2, '0')}`;
}

// Ticks down the Away timers every second
function runAwayTimers() {
    setInterval(() => {
        Object.keys(seats).forEach(seatId => {
            const seat = seats[seatId];
            if (seat.status === 'away' && seat.timer !== null) {
                seat.timer--;
                
                // Update detail view if currently selected
                if (selectedSeatId === seatId) {
                    document.getElementById('active-seat-timer').innerText = formatAwayTimer(seat.timer);
                }
                
                // If away hold expires
                if (seat.timer <= 0) {
                    autoReleaseSeat(seatId);
                }
            }
        });
    }, 1000);
}

// Auto release seat execution
function autoReleaseSeat(seatId) {
    const seat = seats[seatId];
    const prevOccupant = seat.occupant;
    
    seat.status = 'available';
    seat.occupant = 'Unoccupied';
    seat.checkinTime = '—';
    seat.timer = null;
    
    // Log event in ticker
    addLogEvent(`${seatId} released automatically`, 'release');
    
    // Update stats, visuals, detail views
    updateStats();
    updateDeskVisual(seatId);
    
    if (selectedSeatId === seatId) {
        selectSeat(seatId);
    }
}

// Manual Seat booking Simulation
function performCheckin(seatId, studentName) {
    const seat = seats[seatId];
    seat.status = 'occupied';
    seat.occupant = studentName;
    
    const timeStr = new Date().toTimeString().split(' ')[0];
    seat.checkinTime = timeStr;
    seat.timer = null;
    
    // Log event
    addLogEvent(`Seat ${seatId} occupied by ${studentName}`, 'checkin');
    
    // Sync states
    updateStats();
    updateDeskVisual(seatId);
    if (selectedSeatId === seatId) {
        selectSeat(seatId);
    }
}

// Simulate triggering Away Mode
function performSetAway(seatId) {
    const seat = seats[seatId];
    seat.status = 'away';
    seat.timer = 30; // Set to 30 simulated seconds for user evaluation/demo instead of full 20 mins
    
    addLogEvent(`${seatId} entered Away Mode · Seat held`, 'away');
    
    updateStats();
    updateDeskVisual(seatId);
    if (selectedSeatId === seatId) {
        selectSeat(seatId);
    }
}

// Simulate manual release/reclaim
function performRelease(seatId) {
    const seat = seats[seatId];
    const isAway = seat.status === 'away';
    
    seat.status = 'available';
    seat.occupant = 'Unoccupied';
    seat.checkinTime = '—';
    seat.timer = null;
    
    if (isAway) {
        addLogEvent(`Reclaimed Seat ${seatId} · Hold cancelled`, 'reclaim');
    } else {
        addLogEvent(`Released Seat ${seatId} manually`, 'release');
    }
    
    updateStats();
    updateDeskVisual(seatId);
    if (selectedSeatId === seatId) {
        selectSeat(seatId);
    }
}

// Ticker operations logger
const tickerContainer = document.getElementById('ticker-container');
function addLogEvent(message, type = 'normal') {
    const now = new Date();
    const timeStr = now.toTimeString().split(' ')[0].substring(0, 5); // HH:MM
    
    const logItem = document.createElement('div');
    logItem.className = 'ticker-item';
    
    let colorClass = '';
    let arrowSymbol = '▸';
    if (type === 'release') { colorClass = 'release'; arrowSymbol = '▸'; }
    else if (type === 'away') { colorClass = 'away'; arrowSymbol = '▸'; }
    else if (type === 'reclaim') { colorClass = 'reclaim'; arrowSymbol = '▸'; }
    
    logItem.innerHTML = `
        <span class="ticker-time">${timeStr}</span>
        <span class="ticker-msg ${colorClass}">${arrowSymbol} ${message}</span>
    `;
    
    // Insert at beginning of ticker
    tickerContainer.insertBefore(logItem, tickerContainer.firstChild);
    
    // Limit to 20 messages
    while (tickerContainer.children.length > 20) {
        tickerContainer.removeChild(tickerContainer.lastChild);
    }
}

// Recalculate Dashboard statistics
function updateStats() {
    let total = 0, occupied = 0, available = 0, away = 0;
    
    Object.keys(seats).forEach(id => {
        total++;
        const status = seats[id].status;
        if (status === 'occupied') occupied++;
        else if (status === 'available') available++;
        else if (status === 'away') away++;
    });
    
    const utilRate = Math.round((occupied + away) / total * 100);
    
    // Update display HTML
    document.getElementById('stat-total').innerText = total;
    document.getElementById('stat-occupied').innerText = occupied;
    document.getElementById('stat-available').innerText = available;
    document.getElementById('stat-away').innerText = away;
    document.getElementById('stat-util').innerText = `${utilRate}%`;
    
    // Update live badge tracker in nav
    document.getElementById('header-total-seats').innerText = `${available} AVAILABLE / ${total} SEATS`;
}

// Tick the local digital clock in navbar
function startDigitalTwinClock() {
    const clockLabel = document.getElementById('header-clock');
    
    function tick() {
        const d = new Date();
        let hrs = d.getHours();
        const mins = d.getMinutes().toString().padStart(2, '0');
        const ampm = hrs >= 12 ? 'PM' : 'AM';
        
        hrs = hrs % 12;
        hrs = hrs ? hrs : 12; // Handle 0 -> 12
        const hrsStr = hrs.toString().padStart(2, '0');
        
        clockLabel.innerText = `${hrsStr}:${mins} ${ampm}`;
    }
    
    tick();
    setInterval(tick, 1000);
}

// Simulate periodic random library traffic (students moving in/out)
function runTrafficSimulation() {
    setInterval(() => {
        // 40% chance of a random event happening every 8 seconds
        if (Math.random() > 0.4) return;
        
        const seatIds = Object.keys(seats);
        const randomSeatId = seatIds[Math.floor(Math.random() * seatIds.length)];
        const seat = seats[randomSeatId];
        
        // Don't modify the currently selected seat to avoid disrupting user testing
        if (randomSeatId === selectedSeatId) return;
        
        if (seat.status === 'available') {
            // Student checks in
            const randomName = STUDENT_NAMES[Math.floor(Math.random() * STUDENT_NAMES.length)];
            performCheckin(randomSeatId, randomName);
        } else if (seat.status === 'occupied') {
            // Student either leaves completely or goes away (away hold)
            if (Math.random() > 0.5) {
                // Set away
                performSetAway(randomSeatId);
            } else {
                // Release seat
                performRelease(randomSeatId);
            }
        }
    }, 8000);
}

function activateInteractiveMode() {
    isInteractive = true;
    document.body.classList.add('interactive-active');
    document.getElementById('interactive-dashboard').style.display = 'flex';
    
    // Position camera in a nice overview
    resetCameraPosition();
    
    // Trigger window resize so canvas calculates bounds correctly
    onWindowResize();
    
    // Apply filters & search to restore regular visual highlighting
    applyFiltersAndSearch();
}

function deactivateInteractiveMode() {
    isInteractive = false;
    document.body.classList.remove('interactive-active');
    document.getElementById('interactive-dashboard').style.display = 'none';
    
    // Sync the camera position back to scroll state
    updateCameraOnScroll();
}

// ==========================================
// 4. BINDINGS & HANDLERS REGISTER
// ==========================================

function registerUIHandlers() {
    // Backlight intensity slider
    const slider = document.getElementById('backlight-slider');
    const sliderVal = document.getElementById('backlight-val');
    
    slider.addEventListener('input', (e) => {
        const val = e.target.value;
        sliderVal.innerText = `${val}%`;
        spotlightOpacity = val / 100;
        
        // Dynamically update Three.js spotlights
        Object.keys(deskGroups).forEach(id => {
            updateDeskVisual(id);
        });
        
        // Re-apply filter layouts
        applyFiltersAndSearch();
    });
    
    // Style toggle selectors
    const styleLaser = document.getElementById('style-laser');
    const styleShaft = document.getElementById('style-shaft');
    const styleOff = document.getElementById('style-off');
    
    function updateStyleButtons(activeBtn) {
        [styleLaser, styleShaft, styleOff].forEach(btn => {
            btn.style.borderColor = 'rgba(255, 255, 255, 0.15)';
            btn.style.color = 'var(--color-foreground)';
        });
        activeBtn.style.borderColor = 'var(--color-teal)';
        activeBtn.style.color = 'var(--color-teal)';
    }
    
    styleLaser.addEventListener('click', () => {
        spotlightStyle = 'laser';
        updateStyleButtons(styleLaser);
        Object.keys(deskGroups).forEach(updateDeskVisual);
        applyFiltersAndSearch();
    });
    
    styleShaft.addEventListener('click', () => {
        spotlightStyle = 'shaft';
        updateStyleButtons(styleShaft);
        Object.keys(deskGroups).forEach(updateDeskVisual);
        applyFiltersAndSearch();
    });
    
    styleOff.addEventListener('click', () => {
        spotlightStyle = 'off';
        updateStyleButtons(styleOff);
        Object.keys(deskGroups).forEach(updateDeskVisual);
        applyFiltersAndSearch();
    });
    
    // Seat details controls actions
    const checkinBtn = document.getElementById('btn-checkin');
    const awayBtn = document.getElementById('btn-away');
    const reclaimBtn = document.getElementById('btn-reclaim');
    
    // Modal controls
    const qrModal = document.getElementById('qr-checkin-modal');
    const qrDeskCode = document.getElementById('qr-desk-code');
    const qrCancelBtn = document.getElementById('btn-qr-cancel');
    
    checkinBtn.addEventListener('click', () => {
        if (!selectedSeatId) return;
        
        // Open QR simulation modal
        qrDeskCode.innerText = selectedSeatId;
        qrModal.classList.add('active');
        
        // Simulate scanning after 1.5s
        setTimeout(() => {
            if (qrModal.classList.contains('active')) {
                qrModal.classList.remove('active');
                const mockStudent = STUDENT_NAMES[Math.floor(Math.random() * STUDENT_NAMES.length)];
                performCheckin(selectedSeatId, mockStudent);
            }
        }, 1500);
    });
    
    qrCancelBtn.addEventListener('click', () => {
        qrModal.classList.remove('active');
    });
    
    awayBtn.addEventListener('click', () => {
        if (!selectedSeatId) return;
        performSetAway(selectedSeatId);
    });
    
    reclaimBtn.addEventListener('click', () => {
        if (!selectedSeatId) return;
        performRelease(selectedSeatId);
    });
    
    // Camera Reset Button
    document.getElementById('btn-camera-reset').addEventListener('click', () => {
        resetCameraPosition();
    });
    
    // Search input box
    const searchBox = document.getElementById('seat-search');
    searchBox.addEventListener('input', (e) => {
        searchQuery = e.target.value;
        applyFiltersAndSearch();
    });
    
    // Status Filter button triggers
    const filterAll = document.getElementById('filter-all');
    const filterAvail = document.getElementById('filter-available');
    const filterOcc = document.getElementById('filter-occupied');
    const filterAway = document.getElementById('filter-away');
    
    function resetFilterButtons(activeBtn) {
        [filterAll, filterAvail, filterOcc, filterAway].forEach(btn => {
            btn.style.borderColor = 'rgba(255, 255, 255, 0.15)';
            btn.style.color = 'var(--color-foreground)';
        });
        activeBtn.style.borderColor = 'var(--color-teal)';
        activeBtn.style.color = 'var(--color-teal)';
    }
    
    filterAll.addEventListener('click', () => {
        currentFilter = 'all';
        resetFilterButtons(filterAll);
        applyFiltersAndSearch();
    });
    
    filterAvail.addEventListener('click', () => {
        currentFilter = 'available';
        resetFilterButtons(filterAvail);
        applyFiltersAndSearch();
    });
    
    filterOcc.addEventListener('click', () => {
        currentFilter = 'occupied';
        resetFilterButtons(filterOcc);
        applyFiltersAndSearch();
    });
    
    filterAway.addEventListener('click', () => {
        currentFilter = 'away';
        resetFilterButtons(filterAway);
        applyFiltersAndSearch();
    });
    
    // Mode toggling buttons (Story Mode -> Interactive Mode)
    const enterTwinBtns = document.querySelectorAll('.btn-enter-twin');
    enterTwinBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            activateInteractiveMode();
        });
    });
    
    // Mode toggling button (Interactive Mode -> Story Mode)
    document.getElementById('btn-exit-twin').addEventListener('click', () => {
        deactivateInteractiveMode();
    });
    
    // Dot navigation click handlers (Story Mode only)
    const dots = document.querySelectorAll('.scene-dot-container');
    dots.forEach((dot, idx) => {
        dot.addEventListener('click', () => {
            if (isInteractive) return;
            const targetScrollY = idx * window.innerHeight;
            window.scrollTo({ top: targetScrollY, behavior: 'smooth' });
        });
    });

    // Request access button mock triggers
    document.getElementById('req-access-btn').addEventListener('click', () => {
        alert("RestByte OS is currently restricted to Main Library Administrators. Request logged successfully.");
    });
}

// ==========================================
// 5. BOOTSTRAP INITIALIZATION
// ==========================================

window.addEventListener('DOMContentLoaded', () => {
    startDigitalTwinClock();
    initSeatState();
    
    // Populate some initial activity log ticker messages
    addLogEvent("RestByte digital twin initialized", "release");
    addLogEvent("2,418 desks registered on main network", "release");
    addLogEvent("Away auto-reclaim system ACTIVE (20 min hold)", "away");
    
    init3DScene();
    updateDynamicCameraStates();
    updateCameraOnScroll();
    window.addEventListener('scroll', updateCameraOnScroll);
    updateStats();
    
    registerUIHandlers();
    runAwayTimers();
    runTrafficSimulation();
    
    // Apply visual filter settings on load (e.g. style default is laser rings)
    applyFiltersAndSearch();
});
