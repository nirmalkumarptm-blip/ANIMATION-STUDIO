
"use strict";

// =====================================================
// ANIMATION STUDIO - REALISTIC 3D ENGINE V2
// PBR LIGHTING + GLB MODEL SUPPORT + CINEMATIC CAMERA
// =====================================================

const canvas = document.getElementById("videoCanvas");
const ctx = canvas.getContext("2d");
const container = document.getElementById("clay3DContainer");
const sceneList = document.getElementById("sceneList");

const addSceneBtn = document.getElementById("addScene");
const generateScenesBtn = document.getElementById("generateScenesBtn");
const previewBtn = document.getElementById("previewBtn");
const stopBtn = document.getElementById("stopBtn");
const exportBtn = document.getElementById("exportBtn");

const statusMessage = document.getElementById("statusMessage");
const promptInput = document.getElementById("videoPrompt");
const titleInput = document.getElementById("videoTitle");
const styleInput = document.getElementById("videoStyle");
const durationInput = document.getElementById("videoDuration");
const ratioInput = document.getElementById("videoRatio");
const sceneCountInput = document.getElementById("sceneCount");

const THREE = window.THREE;

let scenes = [];
let playing = false;
let frame = null;
let startTime = 0;
let lastFrame = 0;
let mode = "idle";

let renderer = null;
let worldScene = null;
let camera = null;
let world = null;
let activeScene = null;

let recorder = null;
let stream = null;
let chunks = [];

let GLTFLoaderClass = null;
let modelLibrary = {
    temple: null,
    king: null,
    elephant: null,
    worker: null,
    house: null
};

const MATERIALS = {};
const MODEL_SCALE = {
    temple: 1,
    king: 1.8,
    elephant: 2,
    worker: 1.5,
    house: 2
};

function status(message) {
    if (statusMessage) statusMessage.textContent = message;
}

function is3D() {
    return styleInput.value === "realistic3d";
}

function dimensions(preview = false) {
    let w = 1080;
    let h = 1920;

    if (ratioInput.value === "16:9") {
        w = 1920;
        h = 1080;
    } else if (ratioInput.value === "1:1") {
        w = h = 1080;
    }

    if (preview) {
        const scale = 0.5;
        w *= scale;
        h *= scale;
    }

    return { width: w, height: h };
}

function setCanvasSize(preview = false) {
    const size = dimensions(preview);
    canvas.width = size.width;
    canvas.height = size.height;

    if (renderer) resizeRenderer();
}

// =====================================================
// STORY ENGINE
// =====================================================

function detectType(text) {
    const t = text.toLowerCase();

    if (/consecration|kumbabhishekam|inaugurat|completed temple/.test(t)) return "consecration";
    if (/construction|sculptor|granite|carving|stone|architect|builder/.test(t)) return "construction";
    if (/elephant|army|soldier|warrior|battle/.test(t)) return "army";
    if (/king|raja|chola|emperor|palace|royal|coronation/.test(t)) return "kingdom";
    if (/temple|vimana|gopuram|shiva|brihadeeswarar|peruvudaiyar/.test(t)) return "temple";
    if (/cauvery|kaveri|river|boat|water|flood/.test(t)) return "water";
    if (/farmer|farming|paddy|rice|field|agriculture|harvest|village/.test(t)) return "village";
    if (/forest|jungle|woodland/.test(t)) return "forest";
    if (/city|town|street|market|trade|merchant/.test(t)) return "city";
    if (/mountain|hill|valley/.test(t)) return "mountain";

    return "nature";
}

function splitPrompt(text, count) {
    const clean = text.trim().replace(/\s+/g, " ");
    if (!clean) return [];

    let parts = clean.match(/[^.!?]+[.!?]?/g) || [clean];
    parts = parts.map(x => x.trim()).filter(Boolean);

    if (parts.length >= count) {
        return Array.from({ length: count }, (_, i) => {
            const a = Math.floor(i * parts.length / count);
            const b = Math.floor((i + 1) * parts.length / count);
            return parts.slice(a, b).join(" ");
        });
    }

    const words = clean.split(" ");
    return Array.from({ length: count }, (_, i) => {
        const a = Math.floor(i * words.length / count);
        const b = Math.floor((i + 1) * words.length / count);
        return words.slice(a, b).join(" ");
    });
}

function createScenes() {
    const prompt = promptInput.value.trim();

    if (!prompt) {
        status("Please enter your story first.");
        promptInput.focus();
        return;
    }

    stopAnimation();

    const count = Math.max(1, Math.min(30, Number(sceneCountInput.value) || 5));
    const parts = splitPrompt(prompt, count);

    scenes = parts.map((description, i) => ({
        id: Date.now() + i,
        title: i === 0 ? titleInput.value.trim() || "Introduction" : `Scene ${i + 1}`,
        description,
        visualType: detectType(description),
        image: null
    }));

    renderScenes();
    activeScene = null;
    drawScene(scenes[0], 0, 0);

    status(`${scenes.length} scenes created.`);
}

function addScene() {
    scenes.push({
        id: Date.now() + Math.random(),
        title: "New Scene",
        description: "",
        visualType: "nature",
        image: null
    });

    renderScenes();
    status("New scene added.");
}

function renderScenes() {
    sceneList.innerHTML = "";

    scenes.forEach((scene, index) => {
        const card = document.createElement("div");
        card.className = "scene-card";

        const heading = document.createElement("h3");
        heading.textContent = `SCENE ${index + 1}`;

        const title = document.createElement("input");
        title.value = scene.title;
        title.placeholder = "Scene title";
        title.addEventListener("input", () => scene.title = title.value);

        const description = document.createElement("textarea");
        description.value = scene.description;
        description.placeholder = "Describe what happens in this scene";

        description.addEventListener("input", () => {
            scene.description = description.value;
            scene.visualType = detectType(description.value);
            activeScene = null;
        });

        const uploadLabel = document.createElement("label");
        uploadLabel.textContent = "Upload scene image (optional)";

        const imageInput = document.createElement("input");
        imageInput.type = "file";
        imageInput.accept = "image/*";

        imageInput.addEventListener("change", () => {
            const file = imageInput.files[0];
            if (!file) return;

            const image = new Image();
            image.onload = () => {
                scene.image = image;
                status(`Scene ${index + 1} image loaded.`);
            };
            image.src = URL.createObjectURL(file);
        });

        const remove = document.createElement("button");
        remove.type = "button";
        remove.className = "remove-btn";
        remove.textContent = "Remove Scene";

        remove.addEventListener("click", () => {
            stopAnimation();
            scenes = scenes.filter(s => s.id !== scene.id);
            renderScenes();
            activeScene = null;

            if (scenes.length) drawScene(scenes[0], 0, 0);
            else draw2DBackground();

            status("Scene removed.");
        });

        card.append(heading, title, description, uploadLabel, imageInput, remove);
        sceneList.appendChild(card);
    });
}

// =====================================================
// 2D RENDERER
// =====================================================

function draw2DBackground() {
    const w = canvas.width;
    const h = canvas.height;

    const gradient = ctx.createLinearGradient(0, 0, 0, h);
    gradient.addColorStop(0, "#18243b");
    gradient.addColorStop(0.55, "#bd865d");
    gradient.addColorStop(1, "#263e2b");

    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = "#ffe0a0";
    ctx.beginPath();
    ctx.arc(w * 0.78, h * 0.2, Math.min(w, h) * 0.07, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#425d38";
    ctx.fillRect(0, h * 0.68, w, h * 0.32);
}

function draw2DScene(scene) {
    draw2DBackground();

    if (scene.image && scene.image.complete) {
        const image = scene.image;
        const scale = Math.max(canvas.width / image.width, canvas.height / image.height);
        const w = image.width * scale;
        const h = image.height * scale;
        ctx.drawImage(image, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
    }

    const w = canvas.width;
    const h = canvas.height;

    ctx.fillStyle = "rgba(8,12,20,0.82)";
    ctx.fillRect(0, h * 0.8, w, h * 0.2);

    ctx.textAlign = "center";
    ctx.fillStyle = "#f4d28d";
    ctx.font = `bold ${Math.max(25, w * 0.045)}px Georgia`;
    ctx.fillText(scene.title || "ANIMATION STUDIO", w / 2, h * 0.87, w * 0.9);

    ctx.fillStyle = "#ffffff";
    ctx.font = `${Math.max(15, w * 0.023)}px Arial`;
    ctx.fillText(scene.description || "", w / 2, h * 0.93, w * 0.88);
}

// =====================================================
// REALISTIC 3D MATERIALS
// =====================================================

function mat(color, roughness = 0.85, metalness = 0) {
    const key = `${color}-${roughness}-${metalness}`;
    if (MATERIALS[key]) return MATERIALS[key];

    MATERIALS[key] = new THREE.MeshStandardMaterial({
        color,
        roughness,
        metalness
    });

    return MATERIALS[key];
}

function mesh(parent, geometry, material, x, y, z, cast = true) {
    const object = new THREE.Mesh(geometry, material);
    object.position.set(x, y, z);
    object.castShadow = cast;
    object.receiveShadow = true;
    parent.add(object);
    return object;
}

function box(parent, w, h, d, material, x, y, z) {
    return mesh(parent, new THREE.BoxGeometry(w, h, d), material, x, y, z);
}

function sphere(parent, radius, material, x, y, z, sx = 1, sy = 1, sz = 1) {
    const object = mesh(parent, new THREE.SphereGeometry(radius, 32, 24), material, x, y, z);
    object.scale.set(sx, sy, sz);
    return object;
}

function cylinder(parent, top, bottom, height, material, x, y, z, segments = 24) {
    return mesh(parent, new THREE.CylinderGeometry(top, bottom, height, segments), material, x, y, z);
}

// =====================================================
// PROCEDURAL ENVIRONMENT TEXTURES
// =====================================================

function makeGroundTexture() {
    const c = document.createElement("canvas");
    c.width = c.height = 512;
    const g = c.getContext("2d");

    g.fillStyle = "#82764d";
    g.fillRect(0, 0, 512, 512);

    for (let i = 0; i < 9000; i++) {
        const x = Math.random() * 512;
        const y = Math.random() * 512;
        const shade = Math.random() > 0.5 ? "#9c8c5d" : "#5f6840";
        g.globalAlpha = Math.random() * 0.25;
        g.fillStyle = shade;
        g.fillRect(x, y, 2 + Math.random() * 4, 2 + Math.random() * 4);
    }

    g.globalAlpha = 1;

    const texture = new THREE.CanvasTexture(c);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(8, 8);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
}

function createTerrain(parent) {
    const terrainMaterial = new THREE.MeshStandardMaterial({
        map: makeGroundTexture(),
        roughness: 1
    });

    const terrain = mesh(
        parent,
        new THREE.PlaneGeometry(220, 220, 80, 80),
        terrainMaterial,
        0, -0.12, 0,
        false
    );

    terrain.rotation.x = -Math.PI / 2;
    terrain.receiveShadow = true;
    return terrain;
}

function createGrass(parent, x, z, amount = 80) {
    const grassMaterial = mat("#627a37");
    const group = new THREE.Group();

    for (let i = 0; i < amount; i++) {
        const gx = x + (Math.random() - 0.5) * 18;
        const gz = z + (Math.random() - 0.5) * 18;
        const height = 0.25 + Math.random() * 0.6;

        const blade = mesh(
            group,
            new THREE.ConeGeometry(0.045, height, 4),
            grassMaterial,
            gx, height / 2, gz,
            false
        );

        blade.rotation.z = (Math.random() - 0.5) * 0.4;
    }

    parent.add(group);
    return group;
}

// =====================================================
// TREES AND VILLAGES
// =====================================================

function createTree(parent, x, z, scale = 1) {
    const tree = new THREE.Group();

    cylinder(tree, 0.12, 0.24, 2.2, mat("#503322"), 0, 1.1, 0);
    sphere(tree, 1.15, mat("#365d32"), 0, 2.5, 0, 1, 1.05, 0.9);
    sphere(tree, 0.75, mat("#426b36"), -0.6, 2.7, 0.1);
    sphere(tree, 0.75, mat("#2d552e"), 0.6, 2.6, -0.1);

    tree.scale.setScalar(scale);
    tree.position.set(x, 0, z);
    parent.add(tree);

    return tree;
}

function createHouse(parent, x, z, scale = 1) {
    const house = new THREE.Group();

    box(house, 3, 2.2, 2.5, mat("#b99b71"), 0, 1.1, 0);

    const roof = mesh(
        house,
        new THREE.ConeGeometry(2.2, 1.5, 4),
        mat("#79412c"),
        0, 2.85, 0
    );

    roof.rotation.y = Math.PI / 4;

    box(house, 0.65, 1.4, 0.08, mat("#38271d"), 0, 0.7, 1.27);
    box(house, 0.45, 0.55, 0.08, mat("#4d6a6e"), 0.95, 1.5, 1.27);

    house.scale.setScalar(scale);
    house.position.set(x, 0, z);
    parent.add(house);
    return house;
}

function createVillage(parent) {
    for (let i = 0; i < 12; i++) {
        const side = i % 2 ? 1 : -1;
        createHouse(parent, side * (10 + Math.floor(i / 2) * 3), -20 + Math.floor(i / 2) * 8, 0.8);
    }

    for (let i = 0; i < 20; i++) {
        const side = i % 2 ? 1 : -1;
        createTree(parent, side * (12 + Math.random() * 20), -30 + Math.random() * 60, 0.7 + Math.random() * 0.7);
    }
}

// =====================================================
// WATER AND AGRICULTURE
// =====================================================

function createRiver(parent) {
    const waterMaterial = new THREE.MeshPhysicalMaterial({
        color: "#398ba5",
        roughness: 0.13,
        metalness: 0.12,
        clearcoat: 1,
        clearcoatRoughness: 0.1
    });

    const water = mesh(
        parent,
        new THREE.PlaneGeometry(120, 42, 80, 40),
        waterMaterial,
        0, 0.03, -12,
        false
    );

    water.rotation.x = -Math.PI / 2;
    water.userData.isWater = true;

    const bankMaterial = mat("#a99462");
    box(parent, 120, 0.25, 3, bankMaterial, 0, 0.02, 10);
    box(parent, 120, 0.25, 3, bankMaterial, 0, 0.02, -34);

    return water;
}

function createPaddyFields(parent) {
    box(parent, 120, 0.12, 100, mat("#496b32"), 0, -0.02, -5);

    const rows = new THREE.Group();

    for (let r = 0; r < 34; r++) {
        for (let c = 0; c < 65; c++) {
            const x = -55 + c * 1.7;
            const z = -50 + r * 2.7;
            const height = 0.45 + Math.random() * 0.4;

            const plant = mesh(
                rows,
                new THREE.ConeGeometry(0.07, height, 4),
                mat(r % 2 ? "#8a9b3f" : "#a0a84b"),
                x, height / 2, z,
                false
            );

            plant.rotation.z = (Math.random() - 0.5) * 0.25;
        }
    }

    parent.add(rows);

    for (let i = 0; i < 5; i++) {
        box(parent, 120, 0.035, 0.18, mat("#398ba5"), 0, 0.05, -43 + i * 20);
    }
}

// =====================================================
// CHOLA TEMPLE
// =====================================================

function createTemple(parent, x = 0, z = -18, scale = 1) {
    const temple = new THREE.Group();

    const granite = mat("#99816a", 0.92);
    const darkStone = mat("#76604c", 0.9);
    const gold = mat("#c69a48", 0.4, 0.55);

    box(temple, 12, 1, 10, darkStone, 0, 0.5, 0);
    box(temple, 10, 0.65, 8.5, granite, 0, 1.25, 0);
    box(temple, 6, 4.5, 5.5, darkStone, 0, 3.8, -0.2);

    box(temple, 1.5, 2.8, 0.18, mat("#30231b"), 0, 2.8, 2.58);

    // Pillars
    for (let xPos of [-4, -2.7, 2.7, 4]) {
        cylinder(temple, 0.22, 0.3, 3.5, granite, xPos, 2.9, 3.1);
        cylinder(temple, 0.4, 0.4, 0.3, gold, xPos, 4.8, 3.1);
    }

    // Stepped Vimana
    for (let i = 0; i < 13; i++) {
        const width = 8.2 - i * 0.48;
        const y = 6.15 + i * 0.55;

        const tier = box(
            temple,
            width,
            0.58,
            width * 0.82,
            i % 2 ? granite : darkStone,
            0, y, -0.2
        );

        tier.userData.templeTier = true;
    }

    sphere(temple, 0.7, gold, 0, 13.5, -0.2, 1.2, 0.7, 1.2);

    cylinder(temple, 0.08, 0.18, 1.2, gold, 0, 14.3, -0.2);

    // Decorative miniature stone details
    for (let i = 0; i < 6; i++) {
        const y = 2.1 + i * 1.1;
        sphere(temple, 0.18, gold, -3.2, y, 2.75);
        sphere(temple, 0.18, gold, 3.2, y, 2.75);
    }

    temple.scale.setScalar(scale);
    temple.position.set(x, 0, z);
    parent.add(temple);

    return temple;
}

// =====================================================
// HUMAN MODEL - PROCEDURAL FALLBACK
// =====================================================

function createHuman(parent, x, z, options = {}) {
    const person = new THREE.Group();

    const skin = mat(options.skin || "#a96e4c");
    const cloth = mat(options.cloth || "#a53d2d");
    const white = mat("#e4d9bf");
    const dark = mat("#211b18");
    const gold = mat("#c69b46", 0.4, 0.5);

    // Torso and traditional garment
    const torso = mesh(person, new THREE.CapsuleGeometry(0.42, 0.55, 5, 12), cloth, 0, 1.65, 0);
    box(person, 0.85, 0.45, 0.55, white, 0, 0.72, 0);

    sphere(person, 0.34, skin, 0, 2.5, 0, 0.9, 1.1, 0.9);
    sphere(person, 0.35, dark, 0, 2.73, -0.05, 1, 0.4, 0.9);

    sphere(person, 0.045, dark, -0.13, 2.52, 0.3);
    sphere(person, 0.045, dark, 0.13, 2.52, 0.3);

    const leftArm = new THREE.Group();
    const rightArm = new THREE.Group();

    cylinder(leftArm, 0.11, 0.16, 0.85, skin, 0, -0.4, 0);
    cylinder(rightArm, 0.11, 0.16, 0.85, skin, 0, -0.4, 0);

    leftArm.position.set(-0.52, 1.95, 0);
    rightArm.position.set(0.52, 1.95, 0);

    person.add(leftArm, rightArm);

    if (options.royal) {
        // Crown and jewellery
        cylinder(person, 0.28, 0.37, 0.22, gold, 0, 2.84, 0);
        mesh(person, new THREE.ConeGeometry(0.34, 0.7, 12), gold, 0, 3.28, 0);

        const necklace = mesh(
            person,
            new THREE.TorusGeometry(0.35, 0.045, 8, 24),
            gold, 0, 2.05, 0.28
        );

        necklace.rotation.x = Math.PI / 2;
        box(person, 0.9, 0.13, 0.58, gold, 0, 1.1, 0);
    }

    person.position.set(x, 0, z);

    person.userData.isPerson = true;
    person.userData.isKing = !!options.royal;
    person.userData.leftArm = leftArm;
    person.userData.rightArm = rightArm;
    person.userData.phase = Math.random() * 6;
    person.userData.walking = !!options.walking;

    parent.add(person);
    return person;
}

function createKing(parent, x = 0, z = 3) {
    const king = createHuman(parent, x, z, {
        royal: true,
        cloth: "#9e2525"
    });

    king.scale.setScalar(1.15);
    return king;
}

// =====================================================
// ELEPHANT - PROCEDURAL FALLBACK
// =====================================================

function createElephant(parent, x, z, scale = 1) {
    const elephant = new THREE.Group();
    const grey = mat("#666b6d", 0.95);
    const ivory = mat("#e9dfc9");

    sphere(elephant, 0.95, grey, 0, 1.45, 0, 1.25, 0.95, 1.55);
    sphere(elephant, 0.58, grey, 0, 1.75, 1.1);

    const trunk = cylinder(elephant, 0.15, 0.2, 1.1, grey, 0, 1.05, 1.6);
    trunk.rotation.x = -0.3;

    sphere(elephant, 0.48, grey, -0.65, 1.75, 0.8, 0.35, 1, 0.7);
    sphere(elephant, 0.48, grey, 0.65, 1.75, 0.8, 0.35, 1, 0.7);

    for (const side of [-1, 1]) {
        const tusk = mesh(
            elephant,
            new THREE.ConeGeometry(0.11, 0.65, 12),
            ivory,
            side * 0.4, 1.35, 1.5
        );
        tusk.rotation.x = -Math.PI / 2;
    }

    const legs = [];

    for (const lx of [-0.5, 0.5]) {
        for (const lz of [-0.5, 0.5]) {
            const leg = cylinder(elephant, 0.19, 0.23, 0.95, grey, lx, 0.55, lz);
            legs.push(leg);
        }
    }

    elephant.scale.setScalar(scale);
    elephant.position.set(x, 0, z);
    elephant.userData.isElephant = true;
    elephant.userData.legs = legs;
    elephant.userData.trunk = trunk;
    elephant.userData.phase = Math.random() * 6;

    parent.add(elephant);
    return elephant;
}

// =====================================================
// WORKERS AND CONSTRUCTION
// =====================================================

function createWorkers(parent) {
    const workers = [];

    for (let i = 0; i < 8; i++) {
        const worker = createHuman(parent, -8 + i * 2.3, 4 + (i % 2) * 2, {
            cloth: i % 2 ? "#a85e32" : "#c39b53",
            walking: true
        });

        worker.scale.setScalar(0.85);
        workers.push(worker);
    }

    return workers;
}

function createConstruction(parent) {
    const actors = [];

    createTemple(parent, 0, -16, 0.75);

    for (let i = 0; i < 10; i++) {
        const stone = box(
            parent,
            2.2,
            1.15,
            1.7,
            mat("#77736c", 1),
            -9 + (i % 5) * 4,
            0.58,
            5 + Math.floor(i / 5) * 3
        );

        actors.push(stone);
    }

    actors.push(...createWorkers(parent));
    actors.push(createElephant(parent, 9, 5, 0.9));

    return actors;
}

// =====================================================
// SKY, CLOUDS AND ATMOSPHERE
// =====================================================

function createCloud(parent, x, y, z, scale = 1) {
    const cloud = new THREE.Group();
    const cloudMat = new THREE.MeshStandardMaterial({
        color: "#ffffff",
        roughness: 1,
        transparent: true,
        opacity: 0.88
    });

    for (let i = 0; i < 5; i++) {
        sphere(
            cloud,
            0.8 + Math.random() * 0.5,
            cloudMat,
            (i - 2) * 0.8,
            Math.random() * 0.35,
            0,
            1.3, 0.75, 0.9
        );
    }

    cloud.position.set(x, y, z);
    cloud.scale.setScalar(scale);
    cloud.userData.isCloud = true;
    cloud.userData.speed = 0.15 + Math.random() * 0.2;

    parent.add(cloud);
    return cloud;
}

// =====================================================
// PALACE
// =====================================================

function createPalace(parent) {
    const palace = new THREE.Group();
    const stone = mat("#b79a70");
    const gold = mat("#c69b48", 0.4, 0.5);

    box(palace, 18, 1, 12, stone, 0, 0.5, 0);

    for (let i = -4; i <= 4; i++) {
        cylinder(palace, 0.28, 0.38, 7, gold, i * 2, 4, 2);
    }

    box(palace, 20, 0.8, 14, mat("#563b2b"), 0, 7.8, 0);

    palace.position.z = -12;
    parent.add(palace);
    return palace;
}

// =====================================================
// GLB MODEL LOADING
// =====================================================

async function loadGLTFLoader() {
    if (GLTFLoaderClass) return GLTFLoaderClass;

    status("Loading 3D model loader...");

    try {
        const module = await import(
            "https://esm.sh/three@0.160.0/examples/jsm/loaders/GLTFLoader.js"
        );

        GLTFLoaderClass = module.GLTFLoader;
        return GLTFLoaderClass;
    } catch (error) {
        console.error(error);
        throw new Error("Could not load GLB model loader. Check internet connection.");
    }
}

function createModelUploadUI() {
    if (document.getElementById("realisticModelPanel")) return;

    const panel = document.createElement("div");
    panel.id = "realisticModelPanel";
    panel.style.cssText = `
        margin:12px 0;padding:14px;border:1px solid #414b63;
        border-radius:12px;background:#101422;color:white;
    `;

    const heading = document.createElement("strong");
    heading.textContent = "REALISTIC 3D MODEL LIBRARY";

    const info = document.createElement("p");
    info.textContent = "Upload .glb models for temple, king, elephant, worker or house.";

    info.style.fontSize = "13px";

    const select = document.createElement("select");
    select.id = "modelCategory";
    select.style.cssText = "width:100%;padding:10px;margin:8px 0;";

    [
        ["temple", "Temple"],
        ["king", "King / Raja Raja Cholan"],
        ["elephant", "Elephant"],
        ["worker", "Worker / Sculptor"],
        ["house", "Ancient House"]
    ].forEach(([value, label]) => {
        const option = document.createElement("option");
        option.value = value;
        option.textContent = label;
        select.appendChild(option);
    });

    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".glb,.gltf,model/gltf-binary,model/gltf+json";
    input.style.cssText = "display:block;width:100%;margin:8px 0;";

    const button = document.createElement("button");
    button.type = "button";
    button.textContent = "Load 3D Model";

    button.addEventListener("click", async () => {
        const file = input.files[0];
        if (!file) {
            status("Choose a GLB model first.");
            return;
        }

        try {
            const Loader = await loadGLTFLoader();
            const loader = new Loader();
            const url = URL.createObjectURL(file);

            loader.load(url, gltf => {
                const category = select.value;
                const model = gltf.scene;

                model.traverse(object => {
                    if (object.isMesh) {
                        object.castShadow = true;
                        object.receiveShadow = true;

                        if (object.material) {
                            object.material.needsUpdate = true;
                        }
                    }
                });

                modelLibrary[category] = model;
                URL.revokeObjectURL(url);

                activeScene = null;
                status(`${category} 3D model loaded successfully.`);
            }, undefined, error => {
                console.error(error);
                URL.revokeObjectURL(url);
                status("Unable to load this model. Try another GLB file.");
            });
        } catch (error) {
            console.error(error);
            status(error.message);
        }
    });

    panel.append(heading, info, select, input, button);

    const preview = document.querySelector(".preview-wrapper") || container.parentElement;
    preview.parentElement.insertBefore(panel, preview);
}

function addUploadedModel(parent, category, x, y, z, scale = 1) {
    const source = modelLibrary[category];
    if (!source) return null;

    const clone = source.clone(true);
    clone.position.set(x, y, z);
    clone.scale.setScalar(scale * (MODEL_SCALE[category] || 1));

    clone.traverse(object => {
        if (object.isMesh) {
            object.castShadow = true;
            object.receiveShadow = true;
        }
    });

    parent.add(clone);
    return clone;
}

// =====================================================
// 3D SCENE BUILDING
// =====================================================

function buildWorld(sceneData) {
    if (!worldScene) return;

    if (world) {
        worldScene.remove(world);
        disposeWorld(world);
    }

    world = new THREE.Group();
    worldScene.add(world);

    const type = sceneData.visualType || detectType(sceneData.description);
    const text = (sceneData.description || "").toLowerCase();
    const actors = [];

    createTerrain(world);

    // Background atmosphere
    actors.push(
        createCloud(world, -18, 20, -40, 2.5),
        createCloud(world, 10, 22, -45, 3),
        createCloud(world, 28, 18, -30, 2)
    );

    // Distant trees
    for (let i = 0; i < 18; i++) {
        const side = i % 2 ? 1 : -1;
        createTree(world, side * (12 + Math.random() * 20), -35 + Math.random() * 60, 0.8 + Math.random() * 0.7);
    }

    if (type === "water") {
        actors.push(createRiver(world));
        createPaddyFields(world);
        createVillage(world);
    }

    else if (type === "village") {
        createPaddyFields(world);
        createVillage(world);

        for (let i = 0; i < 5; i++) {
            actors.push(createHuman(world, -7 + i * 3, 5, {
                cloth: "#a76c35",
                walking: true
            }));
        }
    }

    else if (type === "city") {
        createVillage(world);
        createPaddyFields(world);
        createPalace(world);
    }

    else if (type === "kingdom") {
        createPalace(world);
        createTemple(world, -16, -28, 0.65);

        const king = addUploadedModel(world, "king", 0, 0, 2, 1) ||
            createKing(world, 0, 2);

        actors.push(king);

        for (let i = 0; i < 5; i++) {
            actors.push(createHuman(world, -7 + i * 3.5, 6, {
                cloth: "#a96e35"
            }));
        }
    }

    else if (type === "temple" || type === "consecration") {
        const temple = addUploadedModel(world, "temple", 0, 0, -18, 1) ||
            createTemple(world, 0, -18, 1.1);

        const king = addUploadedModel(world, "king", 7, 0, 3, 1) ||
            createKing(world, 7, 3);

        actors.push(king);

        for (let i = 0; i < 6; i++) {
            actors.push(createHuman(world, -8 + i * 2.5, 6, {
                cloth: "#a56b37"
            }));
        }

        if (type === "consecration") {
            for (let i = 0; i < 8; i++) {
                cylinder(world, 0.04, 0.05, 9, mat("#b58b42"), -12 + i * 3.5, 4.5, 5);
                box(world, 1.2, 0.8, 0.06, mat("#a82e25"), -11.4 + i * 3.5, 8.7, 5);
            }
        }
    }

    else if (type === "construction") {
        actors.push(...createConstruction(world));

        addUploadedModel(world, "temple", 0, 0, -18, 0.8);
        addUploadedModel(world, "elephant", 10, 0, 5, 1);
    }

    else if (type === "army") {
        createVillage(world);

        actors.push(addUploadedModel(world, "king", 0, 0, 5, 1) ||
            createKing(world, 0, 5));

        for (let i = 0; i < 3; i++) {
            actors.push(addUploadedModel(world, "elephant", -10 + i * 10, 0, 0, 0.9) ||
                createElephant(world, -10 + i * 10, 0, 0.9));
        }

        for (let i = 0; i < 7; i++) {
            actors.push(createHuman(world, -9 + i * 3, 8, {
                cloth: "#873b29"
            }));
        }
    }

    else if (type === "forest") {
        for (let i = 0; i < 45; i++) {
            createTree(world, (Math.random() - 0.5) * 65, (Math.random() - 0.5) * 75, 0.8 + Math.random());
        }
    }

    else if (type === "mountain") {
        for (let i = 0; i < 7; i++) {
            const mountain = mesh(
                world,
                new THREE.ConeGeometry(10 + Math.random() * 5, 20 + Math.random() * 8, 7),
                mat("#71817d"),
                -36 + i * 12,
                8,
                -40
            );
            mountain.rotation.y = Math.random();
        }
    }

    else {
        createPaddyFields(world);
        createVillage(world);
    }

    // Story-based model additions
    if (/elephant/.test(text) && !["army", "construction"].includes(type)) {
        actors.push(addUploadedModel(world, "elephant", -7, 0, 4, 1) ||
            createElephant(world, -7, 4, 1));
    }

    if (/sculptor|artisan|worker|carving/.test(text) && type !== "construction") {
        actors.push(...createWorkers(world));
    }

    // Cinematic camera composition
    let cameraPosition = [0, 16, 32];
    let target = [0, 3, -10];

    if (type === "temple" || type === "consecration") {
        cameraPosition = [19, 14, 32];
        target = [0, 6, -15];
    } else if (type === "construction") {
        cameraPosition = [17, 12, 29];
        target = [0, 4, -10];
    } else if (type === "kingdom") {
        cameraPosition = [18, 12, 28];
        target = [0, 4, -10];
    } else if (type === "water") {
        cameraPosition = [0, 22, 35];
        target = [0, 0, -12];
    } else if (type === "army") {
        cameraPosition = [17, 12, 30];
        target = [0, 3, 0];
    } else if (type === "village") {
        cameraPosition = [0, 17, 34];
        target = [0, 2, -8];
    }

    camera.position.set(...cameraPosition);
    camera.lookAt(...target);

    world.userData.baseCamera = camera.position.clone();
    world.userData.target = new THREE.Vector3(...target);
    world.userData.actors = actors;
    world.userData.sceneType = type;
}

// =====================================================
// DISPOSE OLD WORLD
// =====================================================

function disposeWorld(group) {
    group.traverse(object => {
        if (object.geometry) object.geometry.dispose();

        if (object.material) {
            const materials = Array.isArray(object.material)
                ? object.material
                : [object.material];

            materials.forEach(material => {
                if (material.map && material.map !== MATERIALS.groundMap) {
                    // Shared materials are reused; do not dispose them here.
                }
            });
        }
    });
}

// =====================================================
// INITIALIZE RENDERER
// =====================================================

function init3D() {
    if (!THREE) {
        status("Three.js library not found. Check the Three.js script in HTML.");
        return false;
    }

    if (!container) {
        status("3D preview container not found.");
        return false;
    }

    if (renderer) {
        resizeRenderer();
        return true;
    }

    worldScene = new THREE.Scene();
    worldScene.background = new THREE.Color("#a9c2d0");
    worldScene.fog = new THREE.FogExp2("#a9c2d0", 0.0024);

    camera = new THREE.PerspectiveCamera(42, 9 / 16, 0.1, 500);
    camera.position.set(0, 16, 32);

    renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        preserveDrawingBuffer: true,
        powerPreference: "high-performance"
    });

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;

    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    renderer.domElement.style.display = "block";

    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    // Natural sky lighting
    worldScene.add(new THREE.HemisphereLight("#dcecff", "#66513b", 2.0));

    const sun = new THREE.DirectionalLight("#ffe1b2", 3.5);
    sun.position.set(-25, 45, 25);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -60;
    sun.shadow.camera.right = 60;
    sun.shadow.camera.top = 60;
    sun.shadow.camera.bottom = -60;
    sun.shadow.bias = -0.00015;
    worldScene.add(sun);

    const fill = new THREE.DirectionalLight("#b7d8ef", 1.0);
    fill.position.set(25, 18, -25);
    worldScene.add(fill);

    const warm = new THREE.PointLight("#ffb96e", 0.5, 100);
    warm.position.set(0, 12, 10);
    worldScene.add(warm);

    resizeRenderer();

    buildWorld({
        visualType: "village",
        description: "Ancient Chola village and paddy fields"
    });

    renderer.render(worldScene, camera);

    createModelUploadUI();
    return true;
}

function resizeRenderer() {
    if (!renderer || !camera) return;

    const size = dimensions(false);

    camera.aspect = size.width / size.height;
    camera.updateProjectionMatrix();

    renderer.setSize(size.width, size.height, false);
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";

    if (worldScene) renderer.render(worldScene, camera);
}

// =====================================================
// ANIMATE CHARACTERS AND ENVIRONMENT
// =====================================================

function animateActors(elapsed) {
    if (!world) return;

    const actors = world.userData.actors || [];

    actors.forEach(actor => {
        const phase = actor.userData.phase || 0;

        if (actor.userData.isCloud) {
            actor.position.x += actor.userData.speed * 0.015;
            if (actor.position.x > 55) actor.position.x = -55;
        }

        if (actor.userData.isPerson) {
            const swing = Math.sin(elapsed * 2.4 + phase) * 0.2;

            if (actor.userData.leftArm) {
                actor.userData.leftArm.rotation.z = -0.2 + swing;
            }

            if (actor.userData.rightArm) {
                actor.userData.rightArm.rotation.z = 0.2 - swing;
            }

            if (actor.userData.walking) {
                actor.position.y = Math.abs(Math.sin(elapsed * 3 + phase)) * 0.07;
            }

            if (actor.userData.isKing) {
                actor.rotation.y = Math.sin(elapsed * 0.35) * 0.06;
            }
        }

        if (actor.userData.isElephant) {
            actor.userData.legs.forEach((leg, i) => {
                leg.rotation.x = Math.sin(elapsed * 1.8 + phase + i * Math.PI) * 0.12;
            });

            actor.userData.trunk.rotation.x = -0.3 + Math.sin(elapsed * 1.4 + phase) * 0.12;
        }

        if (actor.userData.isWater && actor.material) {
            actor.material.roughness = 0.12 + Math.sin(elapsed * 1.2) * 0.025;
        }
    });
}

// =====================================================
// CINEMATIC FRAME
// =====================================================

function render3D(sceneData, progress, elapsed) {
    if (!renderer || !worldScene || !camera) return;

    if (activeScene !== sceneData) {
        activeScene = sceneData;
        buildWorld(sceneData);
    }

    if (!world) return;

    const base = world.userData.baseCamera;
    const target = world.userData.target;

    const zoom = Math.sin(progress * Math.PI) * 2.2;
    const drift = Math.sin(elapsed * 0.18) * 0.75;
    const orbit = Math.sin(progress * Math.PI * 2) * 0.6;

    camera.position.set(
        base.x + drift + orbit,
        base.y + Math.sin(elapsed * 0.25) * 0.25,
        base.z - zoom
    );

    camera.lookAt(
        target.x,
        target.y + Math.sin(elapsed * 0.3) * 0.15,
        target.z
    );

    animateActors(elapsed);
    renderer.render(worldScene, camera);
}

// =====================================================
// DRAW
// =====================================================

function drawScene(scene, progress = 0, elapsed = 0) {
    if (!scene) {
        draw2DBackground();
        return;
    }

    if (is3D()) {
        if (!init3D()) return;

        canvas.style.display = "none";
        container.style.display = "block";

        render3D(scene, progress, elapsed);
    } else {
        container.style.display = "none";
        canvas.style.display = "block";

        draw2DScene(scene);
    }
}

// =====================================================
// ANIMATION CONTROL
// =====================================================

function stopAnimation() {
    playing = false;

    if (frame !== null) {
        cancelAnimationFrame(frame);
        frame = null;
    }
}

function playAnimation() {
    if (!scenes.length) {
        status("Create scenes first.");
        return;
    }

    if (mode === "export") {
        status("Stop the current export first.");
        return;
    }

    stopAnimation();
    mode = "preview";

    if (is3D()) {
        if (!init3D()) {
            mode = "idle";
            return;
        }

        canvas.style.display = "none";
        container.style.display = "block";
    } else {
        setCanvasSize(true);
        canvas.style.display = "block";
        container.style.display = "none";
    }

    const total = Math.max(1, Number(durationInput.value) || 30) * 1000;
    const perScene = total / scenes.length;

    startTime = performance.now();
    lastFrame = 0;
    playing = true;

    function tick(now) {
        if (!playing || mode !== "preview") return;

        if (now - lastFrame < 1000 / 24) {
            frame = requestAnimationFrame(tick);
            return;
        }

        lastFrame = now;
        const elapsed = now - startTime;

        if (elapsed >= total) {
            stopAnimation();
            mode = "idle";
            drawScene(scenes[scenes.length - 1], 1, total / 1000);
            status("Preview completed.");
            return;
        }

        const index = Math.min(Math.floor(elapsed / perScene), scenes.length - 1);
        const progress = (elapsed % perScene) / perScene;

        drawScene(scenes[index], progress, elapsed / 1000);
        frame = requestAnimationFrame(tick);
    }

    frame = requestAnimationFrame(tick);
    status(is3D() ? "Playing realistic 3D preview..." : "Playing 2D preview...");
}

function stopPreview() {
    const wasExporting = mode === "export";

    stopAnimation();

    if (wasExporting && recorder && recorder.state !== "inactive") {
        status("Stopping recording...");
        recorder.stop();
        return;
    }

    mode = "idle";

    if (scenes.length) drawScene(scenes[0], 0, 0);
    else draw2DBackground();

    status("Animation stopped.");
}

// =====================================================
// VIDEO EXPORT
// =====================================================

function supportedMimeType() {
    if (!window.MediaRecorder) return "";

    const types = [
        "video/webm;codecs=vp9",
        "video/webm;codecs=vp8",
        "video/webm"
    ];

    return types.find(type => MediaRecorder.isTypeSupported(type)) || "";
}

async function exportVideo() {
    if (!scenes.length) {
        status("Create scenes before exporting.");
        return;
    }

    if (mode === "export") {
        status("Video is already generating.");
        return;
    }

    stopAnimation();
    mode = "export";
    activeScene = null;
    chunks = [];

    const use3D = is3D();

    let captureCanvas;

    if (use3D) {
        if (!init3D()) {
            mode = "idle";
            return;
        }

        container.style.display = "block";
        canvas.style.display = "none";
        resizeRenderer();
        captureCanvas = renderer.domElement;
    } else {
        container.style.display = "none";
        canvas.style.display = "block";
        setCanvasSize(false);
        captureCanvas = canvas;
    }

    const mime = supportedMimeType();

    if (!mime || !captureCanvas.captureStream) {
        mode = "idle";
        status("WebM recording is not supported in this browser.");
        return;
    }

    try {
        stream = captureCanvas.captureStream(24);
        recorder = new MediaRecorder(stream, {
            mimeType: mime,
            videoBitsPerSecond: 10000000
        });
    } catch (error) {
        console.error(error);
        mode = "idle";
        status("Could not start video recording.");
        return;
    }

    recorder.ondataavailable = event => {
        if (event.data && event.data.size) chunks.push(event.data);
    };

    recorder.onerror = error => {
        console.error(error);
        stopAnimation();
        mode = "idle";
        cleanupRecording();
        status("Video recording failed.");
    };

    recorder.onstop = () => {
        const blob = new Blob(chunks, { type: mime });

        if (blob.size) {
            const url = URL.createObjectURL(blob);
            const link = document.createElement("a");

            link.href = url;
            link.download = "animation-studio-video.webm";
            document.body.appendChild(link);
            link.click();
            link.remove();

            setTimeout(() => URL.revokeObjectURL(url), 30000);
            status("Video exported successfully. Check Downloads.");
        } else {
            status("No video data was recorded.");
        }

        cleanupRecording();
        mode = "idle";
        playing = false;
        frame = null;

        exportBtn.disabled = false;
        exportBtn.textContent = "Generate Video";
    };

    const total = Math.max(1, Number(durationInput.value) || 30) * 1000;
    const perScene = total / scenes.length;

    exportBtn.disabled = true;
    exportBtn.textContent = "Generating...";

    try {
        recorder.start(1000);
    } catch (error) {
        console.error(error);
        cleanupRecording();
        mode = "idle";
        exportBtn.disabled = false;
        exportBtn.textContent = "Generate Video";
        status("Recording could not start.");
        return;
    }

    startTime = performance.now();
    lastFrame = 0;
    playing = true;

    function recordTick(now) {
        if (!playing || mode !== "export") return;

        const elapsed = now - startTime;

        if (elapsed >= total) {
            stopAnimation();
            drawScene(scenes[scenes.length - 1], 1, total / 1000);

            if (recorder && recorder.state !== "inactive") {
                recorder.stop();
            }
            return;
        }

        const index = Math.min(Math.floor(elapsed / perScene), scenes.length - 1);
        const progress = (elapsed % perScene) / perScene;

        drawScene(scenes[index], progress, elapsed / 1000);
        frame = requestAnimationFrame(recordTick);
    }

    frame = requestAnimationFrame(recordTick);
    status(use3D ? "Generating cinematic 3D video..." : "Generating 2D video...");
}

function cleanupRecording() {
    if (stream) {
        stream.getTracks().forEach(track => track.stop());
        stream = null;
    }

    recorder = null;
    chunks = [];
}

// =====================================================
// EVENT LISTENERS
// =====================================================

generateScenesBtn.addEventListener("click", createScenes);
addSceneBtn.addEventListener("click", addScene);
previewBtn.addEventListener("click", playAnimation);
stopBtn.addEventListener("click", stopPreview);
exportBtn.addEventListener("click", exportVideo);

styleInput.addEventListener("change", () => {
    stopAnimation();

    if (mode === "export" && recorder && recorder.state !== "inactive") {
        recorder.stop();
    }

    mode = "idle";
    activeScene = null;

    if (is3D()) {
        if (!init3D()) return;

        canvas.style.display = "none";
        container.style.display = "block";

        if (scenes.length) {
            drawScene(scenes[0], 0, 0);
        } else {
            renderer.render(worldScene, camera);
        }

        status("Realistic 3D mode selected.");
    } else {
        container.style.display = "none";
        canvas.style.display = "block";
        setCanvasSize(false);

        if (scenes.length) drawScene(scenes[0], 0, 0);
        else draw2DBackground();

        status("2D mode selected.");
    }
});

ratioInput.addEventListener("change", () => {
    if (mode !== "idle") return;

    setCanvasSize(false);

    if (is3D()) {
        resizeRenderer();
        activeScene = null;
        if (scenes.length) drawScene(scenes[0], 0, 0);
    } else if (scenes.length) {
        drawScene(scenes[0], 0, 0);
    } else {
        draw2DBackground();
    }
});

window.addEventListener("resize", () => {
    if (renderer) resizeRenderer();
});

// =====================================================
// START APP
// =====================================================

setCanvasSize(false);

if (is3D()) {
    if (init3D()) {
        canvas.style.display = "none";
        container.style.display = "block";
        status("Realistic 3D engine initialized.");
    }
} else {
    canvas.style.display = "block";
    container.style.display = "none";
    draw2DBackground();
}

console.log("ANIMATION STUDIO - REALISTIC 3D ENGINE V2 LOADED");
