
"use strict";

/* =========================================================
   ANIMATION STUDIO - CINEMATIC STORY ENGINE
   Three.js 0.160.0
   Camera cuts + character locomotion + GLB support
========================================================= */

// ---------------------------------------------------------
// ELEMENTS
// ---------------------------------------------------------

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

const cameraModeInput = document.getElementById("cameraMode");
const qualityInput = document.getElementById("renderQuality");
const assetLibraryMount = document.getElementById("assetLibraryMount");

const THREE = window.THREE;

// ---------------------------------------------------------
// APP STATE
// ---------------------------------------------------------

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

const sharedMaterials = {};
const textureCache = {};

const MODEL_SCALE = {
    temple: 1,
    king: 1.8,
    elephant: 2,
    worker: 1.5,
    house: 2
};

const SHOT_SEQUENCE = [
    "drone",
    "wide",
    "tracking",
    "close",
    "low",
    "orbit",
    "overShoulder"
];

const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = t => t * t * (3 - 2 * t);

function status(message) {
    if (statusMessage) statusMessage.textContent = message;
}

function is3D() {
    return styleInput.value === "realistic3d";
}

function getQuality() {
    return qualityInput?.value || "balanced";
}

function getCameraMode() {
    return cameraModeInput?.value || "auto";
}

// ---------------------------------------------------------
// VIDEO DIMENSIONS
// ---------------------------------------------------------

function dimensions(preview = false) {
    let width = 1080;
    let height = 1920;

    if (ratioInput.value === "16:9") {
        width = 1920;
        height = 1080;
    } else if (ratioInput.value === "1:1") {
        width = 1080;
        height = 1080;
    }

    if (preview) {
        width *= 0.5;
        height *= 0.5;
    }

    return { width, height };
}

function setCanvasSize(preview = false) {
    const size = dimensions(preview);
    canvas.width = size.width;
    canvas.height = size.height;
}

// ---------------------------------------------------------
// STORY CLASSIFICATION
// ---------------------------------------------------------

function detectType(description) {
    const text = description.toLowerCase();

    if (/consecration|kumbabhishekam|inaugurat|completed temple|temple opening/.test(text)) {
        return "consecration";
    }

    if (/construction|sculptor|granite|carving|stone|architect|builder|building temple/.test(text)) {
        return "construction";
    }

    if (/elephant|army|soldier|warrior|battle|marching/.test(text)) {
        return "army";
    }

    if (/king|raja|chola|emperor|palace|royal|coronation/.test(text)) {
        return "kingdom";
    }

    if (/temple|vimana|gopuram|shiva|brihadeeswarar|peruvudaiyar/.test(text)) {
        return "temple";
    }

    if (/cauvery|kaveri|river|boat|water|flood/.test(text)) {
        return "water";
    }

    if (/farmer|farming|paddy|rice|field|agriculture|harvest|village/.test(text)) {
        return "village";
    }

    if (/forest|jungle|woodland/.test(text)) {
        return "forest";
    }

    if (/city|town|street|market|trade|merchant/.test(text)) {
        return "city";
    }

    if (/mountain|hill|valley/.test(text)) {
        return "mountain";
    }

    return "nature";
}

function splitPrompt(text, count) {
    const clean = text.trim().replace(/\s+/g, " ");
    if (!clean) return [];

    let parts = clean.match(/[^.!?]+[.!?]?/g) || [clean];
    parts = parts.map(item => item.trim()).filter(Boolean);

    if (parts.length >= count) {
        return Array.from({ length: count }, (_, i) => {
            const start = Math.floor(i * parts.length / count);
            const end = Math.floor((i + 1) * parts.length / count);
            return parts.slice(start, end).join(" ");
        });
    }

    const words = clean.split(" ");

    return Array.from({ length: count }, (_, i) => {
        const start = Math.floor(i * words.length / count);
        const end = Math.floor((i + 1) * words.length / count);
        return words.slice(start, end).join(" ");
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

    const count = clamp(Number(sceneCountInput.value) || 5, 1, 30);
    const parts = splitPrompt(prompt, count);

    scenes = parts.map((description, index) => ({
        id: Date.now() + index,
        title: index === 0
            ? titleInput.value.trim() || "Introduction"
            : `Scene ${index + 1}`,
        description,
        visualType: detectType(description),
        image: null,
        camera: "auto"
    }));

    renderScenes();
    activeScene = null;

    if (is3D()) {
        init3D();
    }

    drawScene(scenes[0], 0, 0);
    status(`${scenes.length} scenes created successfully.`);
}

function addScene() {
    scenes.push({
        id: Date.now() + Math.random(),
        title: "New Scene",
        description: "",
        visualType: "nature",
        image: null,
        camera: "auto"
    });

    renderScenes();
    status("New scene added.");
}

// ---------------------------------------------------------
// SCENE EDITOR
// ---------------------------------------------------------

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

        title.addEventListener("input", () => {
            scene.title = title.value;
        });

        const description = document.createElement("textarea");
        description.value = scene.description;
        description.placeholder = "Describe the actions, characters and location.";

        description.addEventListener("input", () => {
            scene.description = description.value;
            scene.visualType = detectType(description.value);
            activeScene = null;
        });

        const cameraLabel = document.createElement("label");
        cameraLabel.textContent = "Scene Camera";

        const cameraSelect = document.createElement("select");

        [
            ["auto", "Automatic Cinematic Shots"],
            ["drone", "Drone / Aerial"],
            ["wide", "Wide Establishing"],
            ["close", "Close-up"],
            ["low", "Low-angle"],
            ["tracking", "Tracking"],
            ["orbit", "Orbit"],
            ["overShoulder", "Over-the-shoulder"]
        ].forEach(([value, label]) => {
            const option = document.createElement("option");
            option.value = value;
            option.textContent = label;
            cameraSelect.appendChild(option);
        });

        cameraSelect.value = scene.camera || "auto";

        cameraSelect.addEventListener("change", () => {
            scene.camera = cameraSelect.value;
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

            image.onerror = () => {
                status("Could not load this image.");
            };

            image.src = URL.createObjectURL(file);
        });

        const remove = document.createElement("button");
        remove.type = "button";
        remove.className = "secondary-btn";
        remove.textContent = "Remove Scene";

        remove.addEventListener("click", () => {
            stopAnimation();
            scenes = scenes.filter(item => item.id !== scene.id);
            renderScenes();
            activeScene = null;

            if (scenes.length) {
                drawScene(scenes[0], 0, 0);
            } else {
                draw2DBackground();
            }

            status("Scene removed.");
        });

        card.append(
            heading,
            title,
            description,
            cameraLabel,
            cameraSelect,
            uploadLabel,
            imageInput,
            remove
        );

        sceneList.appendChild(card);
    });
}

// ---------------------------------------------------------
// 2D ILLUSTRATION RENDERER
// ---------------------------------------------------------

function draw2DBackground() {
    const w = canvas.width;
    const h = canvas.height;

    const gradient = ctx.createLinearGradient(0, 0, 0, h);
    gradient.addColorStop(0, "#18243b");
    gradient.addColorStop(0.52, "#bd865d");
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

function draw2DScene(scene, progress = 0, elapsed = 0) {
    draw2DBackground();

    const w = canvas.width;
    const h = canvas.height;

    if (scene.image && scene.image.complete) {
        const image = scene.image;
        const scale = Math.max(w / image.width, h / image.height);
        const imageWidth = image.width * scale;
        const imageHeight = image.height * scale;

        const movement = progress * w * 0.035;

        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, w, h);
        ctx.clip();

        ctx.drawImage(
            image,
            (w - imageWidth) / 2 - movement,
            (h - imageHeight) / 2,
            imageWidth,
            imageHeight
        );

        ctx.restore();
    } else {
        drawIllustration(scene, progress, elapsed);
    }

    const fade = ctx.createLinearGradient(0, h * 0.68, 0, h);
    fade.addColorStop(0, "rgba(8,12,20,0)");
    fade.addColorStop(1, "rgba(8,12,20,0.9)");

    ctx.fillStyle = fade;
    ctx.fillRect(0, h * 0.68, w, h * 0.32);

    ctx.textAlign = "center";
    ctx.fillStyle = "#f4d28d";
    ctx.font = `bold ${Math.max(25, w * 0.045)}px Georgia`;
    ctx.fillText(scene.title || "ANIMATION STUDIO", w / 2, h * 0.88, w * 0.9);

    ctx.fillStyle = "#ffffff";
    ctx.font = `${Math.max(15, w * 0.022)}px Arial`;
    ctx.fillText(scene.description || "", w / 2, h * 0.94, w * 0.88);
}

function drawIllustration(scene, progress, elapsed) {
    const w = canvas.width;
    const h = canvas.height;
    const type = scene.visualType || detectType(scene.description);

    ctx.save();

    if (type === "water") {
        ctx.fillStyle = "#397f9c";
        ctx.fillRect(0, h * 0.55, w, h * 0.3);

        for (let i = 0; i < 24; i++) {
            const x = ((i * 137 + elapsed * 45) % w);
            const y = h * 0.62 + (i % 8) * 20;

            ctx.strokeStyle = "rgba(220,240,240,0.4)";
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.moveTo(x, y);
            ctx.lineTo(x + 70, y);
            ctx.stroke();
        }
    }

    if (type === "village" || type === "construction" || type === "city") {
        for (let i = 0; i < 7; i++) {
            const x = w * (i / 7) + 15;
            const y = h * 0.48;

            ctx.fillStyle = "#b68c5c";
            ctx.fillRect(x, y, w * 0.1, h * 0.15);

            ctx.fillStyle = "#7d3f2d";
            ctx.beginPath();
            ctx.moveTo(x - 10, y);
            ctx.lineTo(x + w * 0.05, y - h * 0.06);
            ctx.lineTo(x + w * 0.1 + 10, y);
            ctx.fill();
        }
    }

    if (type === "temple" || type === "consecration" || type === "construction") {
        const center = w / 2;
        const baseY = h * 0.7;

        ctx.fillStyle = "#a28b70";
        ctx.fillRect(center - w * 0.19, baseY - h * 0.2, w * 0.38, h * 0.2);

        for (let i = 0; i < 9; i++) {
            const tierWidth = w * (0.34 - i * 0.027);
            const tierY = baseY - h * 0.2 - (i + 1) * h * 0.038;

            ctx.fillStyle = i % 2 ? "#8d755f" : "#b49b7b";
            ctx.fillRect(
                center - tierWidth / 2,
                tierY,
                tierWidth,
                h * 0.04
            );
        }

        ctx.fillStyle = "#d5aa57";
        ctx.beginPath();
        ctx.arc(center, baseY - h * 0.57, w * 0.025, 0, Math.PI * 2);
        ctx.fill();
    }

    // Moving story silhouettes
    const actorX = lerp(w * 0.12, w * 0.78, smooth(progress));

    ctx.fillStyle = "#392a22";
    ctx.beginPath();
    ctx.arc(actorX, h * 0.63, w * 0.025, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillRect(actorX - w * 0.025, h * 0.65, w * 0.05, h * 0.1);

    ctx.restore();
}

// ---------------------------------------------------------
// THREE.JS MATERIALS AND OBJECT HELPERS
// ---------------------------------------------------------

function material(color, roughness = 0.85, metalness = 0) {
    const key = `${color}_${roughness}_${metalness}`;

    if (sharedMaterials[key]) return sharedMaterials[key];

    sharedMaterials[key] = new THREE.MeshStandardMaterial({
        color,
        roughness,
        metalness
    });

    return sharedMaterials[key];
}

function addMesh(parent, geometry, mat, x, y, z, cast = true) {
    const object = new THREE.Mesh(geometry, mat);
    object.position.set(x, y, z);
    object.castShadow = cast;
    object.receiveShadow = true;
    parent.add(object);
    return object;
}

function addBox(parent, width, height, depth, mat, x, y, z) {
    return addMesh(
        parent,
        new THREE.BoxGeometry(width, height, depth),
        mat, x, y, z
    );
}

function addSphere(parent, radius, mat, x, y, z, sx = 1, sy = 1, sz = 1) {
    const object = addMesh(
        parent,
        new THREE.SphereGeometry(radius, 24, 18),
        mat, x, y, z
    );

    object.scale.set(sx, sy, sz);
    return object;
}

function addCylinder(parent, top, bottom, height, mat, x, y, z, segments = 20) {
    return addMesh(
        parent,
        new THREE.CylinderGeometry(top, bottom, height, segments),
        mat, x, y, z
    );
}

// ---------------------------------------------------------
// GROUND TEXTURE
// ---------------------------------------------------------

function makeGroundTexture() {
    if (textureCache.ground) return textureCache.ground;

    const c = document.createElement("canvas");
    c.width = c.height = 512;

    const g = c.getContext("2d");
    g.fillStyle = "#82764d";
    g.fillRect(0, 0, 512, 512);

    for (let i = 0; i < 4500; i++) {
        g.globalAlpha = Math.random() * 0.3;
        g.fillStyle = Math.random() > 0.5 ? "#a09165" : "#5f6840";
        g.fillRect(
            Math.random() * 512,
            Math.random() * 512,
            2 + Math.random() * 4,
            2 + Math.random() * 4
        );
    }

    g.globalAlpha = 1;

    const texture = new THREE.CanvasTexture(c);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(8, 8);
    texture.colorSpace = THREE.SRGBColorSpace;

    textureCache.ground = texture;
    return texture;
}

function createTerrain(parent) {
    const groundMat = new THREE.MeshStandardMaterial({
        map: makeGroundTexture(),
        roughness: 1
    });

    const ground = addMesh(
        parent,
        new THREE.PlaneGeometry(220, 220),
        groundMat,
        0, -0.1, 0,
        false
    );

    ground.rotation.x = -Math.PI / 2;
    return ground;
}

// ---------------------------------------------------------
// ENVIRONMENT
// ---------------------------------------------------------

function createTree(parent, x, z, scale = 1) {
    const tree = new THREE.Group();

    addCylinder(tree, 0.12, 0.22, 2, material("#503322"), 0, 1, 0);
    addSphere(tree, 1.05, material("#365d32"), 0, 2.5, 0, 1, 1, 0.9);
    addSphere(tree, 0.7, material("#426b36"), -0.55, 2.7, 0.1);
    addSphere(tree, 0.7, material("#2d552e"), 0.55, 2.6, -0.1);

    tree.position.set(x, 0, z);
    tree.scale.setScalar(scale);
    parent.add(tree);

    return tree;
}

function createHouse(parent, x, z, scale = 1) {
    const house = new THREE.Group();

    addBox(house, 3, 2.2, 2.5, material("#b99b71"), 0, 1.1, 0);

    const roof = addMesh(
        house,
        new THREE.ConeGeometry(2.2, 1.5, 4),
        material("#79412c"),
        0, 2.85, 0
    );

    roof.rotation.y = Math.PI / 4;

    addBox(house, 0.65, 1.4, 0.08, material("#38271d"), 0, 0.7, 1.27);

    house.position.set(x, 0, z);
    house.scale.setScalar(scale);
    parent.add(house);

    return house;
}

function createVillage(parent) {
    for (let i = 0; i < 10; i++) {
        const side = i % 2 ? 1 : -1;
        createHouse(
            parent,
            side * (10 + Math.floor(i / 2) * 3),
            -20 + Math.floor(i / 2) * 8,
            0.8
        );
    }

    for (let i = 0; i < 18; i++) {
        const side = i % 2 ? 1 : -1;
        createTree(
            parent,
            side * (12 + Math.random() * 20),
            -30 + Math.random() * 60,
            0.7 + Math.random() * 0.7
        );
    }
}

function createRiver(parent) {
    const waterMat = new THREE.MeshPhysicalMaterial({
        color: "#398ba5",
        roughness: 0.14,
        metalness: 0.1,
        clearcoat: 1,
        clearcoatRoughness: 0.1
    });

    const water = addMesh(
        parent,
        new THREE.PlaneGeometry(120, 42),
        waterMat,
        0, 0.02, -12,
        false
    );

    water.rotation.x = -Math.PI / 2;
    water.userData.isWater = true;

    addBox(parent, 120, 0.2, 3, material("#a99462"), 0, 0, 10);
    addBox(parent, 120, 0.2, 3, material("#a99462"), 0, 0, -34);

    return water;
}

function createPaddyFields(parent) {
    addBox(parent, 120, 0.12, 100, material("#496b32"), 0, -0.02, -5);

    const plants = new THREE.Group();

    for (let row = 0; row < 20; row++) {
        for (let col = 0; col < 42; col++) {
            const x = -48 + col * 2.3;
            const z = -35 + row * 3.4;
            const height = 0.35 + Math.random() * 0.3;

            addMesh(
                plants,
                new THREE.ConeGeometry(0.07, height, 4),
                material(row % 2 ? "#8a9b3f" : "#a0a84b"),
                x, height / 2, z,
                false
            );
        }
    }

    parent.add(plants);
}

// ---------------------------------------------------------
// TEMPLE ENVIRONMENT
// ---------------------------------------------------------

function createTemple(parent, x = 0, z = -18, scale = 1) {
    const temple = new THREE.Group();

    const granite = material("#99816a", 0.92);
    const darkStone = material("#76604c", 0.9);
    const gold = material("#c69a48", 0.4, 0.55);

    addBox(temple, 12, 1, 10, darkStone, 0, 0.5, 0);
    addBox(temple, 10, 0.65, 8.5, granite, 0, 1.25, 0);
    addBox(temple, 6, 4.5, 5.5, darkStone, 0, 3.8, -0.2);
    addBox(temple, 1.5, 2.8, 0.18, material("#30231b"), 0, 2.8, 2.58);

    for (const xPos of [-4, -2.7, 2.7, 4]) {
        addCylinder(temple, 0.22, 0.3, 3.5, granite, xPos, 2.9, 3.1);
        addCylinder(temple, 0.4, 0.4, 0.3, gold, xPos, 4.8, 3.1);
    }

    for (let i = 0; i < 13; i++) {
        const width = 8.2 - i * 0.48;
        const y = 6.15 + i * 0.55;

        addBox(
            temple,
            width,
            0.58,
            width * 0.82,
            i % 2 ? granite : darkStone,
            0, y, -0.2
        );
    }

    addSphere(temple, 0.7, gold, 0, 13.5, -0.2, 1.2, 0.7, 1.2);
    addCylinder(temple, 0.08, 0.18, 1.2, gold, 0, 14.3, -0.2);

    for (let i = 0; i < 6; i++) {
        const y = 2.1 + i * 1.1;
        addSphere(temple, 0.18, gold, -3.2, y, 2.75);
        addSphere(temple, 0.18, gold, 3.2, y, 2.75);
    }

    temple.scale.setScalar(scale);
    temple.position.set(x, 0, z);
    parent.add(temple);

    return temple;
}

// ---------------------------------------------------------
// PROCEDURAL HUMAN ACTOR
// ---------------------------------------------------------

function createHuman(parent, x, z, options = {}) {
    const person = new THREE.Group();

    const skin = material(options.skin || "#a96e4c");
    const cloth = material(options.cloth || "#a53d2d");
    const white = material("#e4d9bf");
    const dark = material("#211b18");
    const gold = material("#c69b46", 0.4, 0.5);

    addMesh(
        person,
        new THREE.CapsuleGeometry(0.42, 0.55, 5, 12),
        cloth,
        0, 1.65, 0
    );

    addBox(person, 0.85, 0.45, 0.55, white, 0, 0.72, 0);
    addSphere(person, 0.34, skin, 0, 2.5, 0, 0.9, 1.1, 0.9);
    addSphere(person, 0.35, dark, 0, 2.73, -0.05, 1, 0.4, 0.9);

    addSphere(person, 0.045, dark, -0.13, 2.52, 0.3);
    addSphere(person, 0.045, dark, 0.13, 2.52, 0.3);

    const leftArm = new THREE.Group();
    const rightArm = new THREE.Group();

    addCylinder(leftArm, 0.11, 0.16, 0.85, skin, 0, -0.4, 0);
    addCylinder(rightArm, 0.11, 0.16, 0.85, skin, 0, -0.4, 0);

    leftArm.position.set(-0.52, 1.95, 0);
    rightArm.position.set(0.52, 1.95, 0);

    person.add(leftArm, rightArm);

    const leftLeg = addCylinder(
        person, 0.14, 0.17, 0.85, white,
        -0.22, 0.25, 0
    );

    const rightLeg = addCylinder(
        person, 0.14, 0.17, 0.85, white,
        0.22, 0.25, 0
    );

    if (options.royal) {
        addCylinder(person, 0.28, 0.37, 0.22, gold, 0, 2.84, 0);

        addMesh(
            person,
            new THREE.ConeGeometry(0.34, 0.7, 12),
            gold,
            0, 3.28, 0
        );

        const necklace = addMesh(
            person,
            new THREE.TorusGeometry(0.35, 0.045, 8, 24),
            gold,
            0, 2.05, 0.28
        );

        necklace.rotation.x = Math.PI / 2;
    }

    person.position.set(x, 0, z);

    person.userData.isPerson = true;
    person.userData.isKing = !!options.royal;
    person.userData.leftArm = leftArm;
    person.userData.rightArm = rightArm;
    person.userData.leftLeg = leftLeg;
    person.userData.rightLeg = rightLeg;
    person.userData.phase = Math.random() * 6;
    person.userData.walking = options.walking !== false;
    person.userData.path = options.path || null;
    person.userData.startPosition = new THREE.Vector3(x, 0, z);
    person.userData.travelDistance = options.travelDistance || 8;
    person.userData.travelDirection = options.direction || 1;
    person.userData.action = options.action || "walk";

    parent.add(person);
    return person;
}

function createKing(parent, x = 0, z = 3) {
    const king = createHuman(parent, x, z, {
        royal: true,
        cloth: "#9e2525",
        action: "walk",
        travelDistance: 5
    });

    king.scale.setScalar(1.15);
    return king;
}

// ---------------------------------------------------------
// PROCEDURAL ELEPHANT
// ---------------------------------------------------------

function createElephant(parent, x, z, scale = 1) {
    const elephant = new THREE.Group();

    const grey = material("#666b6d", 0.95);
    const ivory = material("#e9dfc9");

    addSphere(elephant, 0.95, grey, 0, 1.45, 0, 1.25, 0.95, 1.55);
    addSphere(elephant, 0.58, grey, 0, 1.75, 1.1);

    const trunk = addCylinder(elephant, 0.15, 0.2, 1.1, grey, 0, 1.05, 1.6);
    trunk.rotation.x = -0.3;

    addSphere(elephant, 0.48, grey, -0.65, 1.75, 0.8, 0.35, 1, 0.7);
    addSphere(elephant, 0.48, grey, 0.65, 1.75, 0.8, 0.35, 1, 0.7);

    for (const side of [-1, 1]) {
        const tusk = addMesh(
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
            const leg = addCylinder(
                elephant, 0.19, 0.23, 0.95,
                grey, lx, 0.55, lz
            );

            legs.push(leg);
        }
    }

    elephant.scale.setScalar(scale);
    elephant.position.set(x, 0, z);

    elephant.userData.isElephant = true;
    elephant.userData.legs = legs;
    elephant.userData.trunk = trunk;
    elephant.userData.phase = Math.random() * 6;
    elephant.userData.startPosition = new THREE.Vector3(x, 0, z);
    elephant.userData.travelDistance = 10;

    parent.add(elephant);
    return elephant;
}

// ---------------------------------------------------------
// CLOUDS AND PALACE
// ---------------------------------------------------------

function createCloud(parent, x, y, z, scale = 1) {
    const cloud = new THREE.Group();

    const cloudMat = new THREE.MeshStandardMaterial({
        color: "#ffffff",
        roughness: 1,
        transparent: true,
        opacity: 0.88
    });

    for (let i = 0; i < 5; i++) {
        addSphere(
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
    cloud.userData.startX = x;
    cloud.userData.speed = 0.5 + Math.random() * 0.3;

    parent.add(cloud);
    return cloud;
}

function createPalace(parent) {
    const palace = new THREE.Group();
    const stone = material("#b79a70");
    const gold = material("#c69b48", 0.4, 0.5);

    addBox(palace, 18, 1, 12, stone, 0, 0.5, 0);

    for (let i = -4; i <= 4; i++) {
        addCylinder(palace, 0.28, 0.38, 7, gold, i * 2, 4, 2);
    }

    addBox(palace, 20, 0.8, 14, material("#563b2b"), 0, 7.8, 0);

    palace.position.z = -12;
    parent.add(palace);
    return palace;
}

// ---------------------------------------------------------
// GLB / GLTF MODEL LIBRARY
// ---------------------------------------------------------

async function loadGLTFLoader() {
    if (GLTFLoaderClass) return GLTFLoaderClass;

    status("Loading 3D model loader...");

    const module = await import(
        "https://esm.sh/three@0.160.0/examples/jsm/loaders/GLTFLoader.js"
    );

    GLTFLoaderClass = module.GLTFLoader;
    return GLTFLoaderClass;
}

function createModelUploadUI() {
    if (!assetLibraryMount || document.getElementById("modelUploadPanel")) return;

    const panel = document.createElement("div");
    panel.id = "modelUploadPanel";

    const select = document.createElement("select");
    select.id = "modelCategory";

    const categories = [
        ["temple", "Temple"],
        ["king", "King / Raja Raja Cholan"],
        ["elephant", "Elephant"],
        ["worker", "Worker / Sculptor"],
        ["house", "Ancient House"]
    ];

    categories.forEach(([value, label]) => {
        const option = document.createElement("option");
        option.value = value;
        option.textContent = label;
        select.appendChild(option);
    });

    const file = document.createElement("input");
    file.type = "file";
    file.accept = ".glb,.gltf,model/gltf-binary,model/gltf+json";

    const button = document.createElement("button");
    button.type = "button";
    button.className = "secondary-btn";
    button.textContent = "Load 3D Model";

    const info = document.createElement("p");
    info.textContent = "Choose a model category and upload a GLB or GLTF file.";

    button.addEventListener("click", async () => {
        const selectedFile = file.files[0];

        if (!selectedFile) {
            status("Choose a 3D model first.");
            return;
        }

        const category = select.value;

        try {
            const Loader = await loadGLTFLoader();
            const loader = new Loader();
            const objectURL = URL.createObjectURL(selectedFile);

            status(`Loading ${category} model...`);

            loader.load(
                objectURL,
                gltf => {
                    modelLibrary[category] = gltf.scene;

                    gltf.scene.traverse(object => {
                        if (object.isMesh) {
                            object.castShadow = true;
                            object.receiveShadow = true;
                        }
                    });

                    URL.revokeObjectURL(objectURL);

                    activeScene = null;
                    status(`${category} model loaded successfully.`);
                },
                undefined,
                error => {
                    console.error(error);
                    URL.revokeObjectURL(objectURL);
                    status("Model loading failed. Check the file format.");
                }
            );
        } catch (error) {
            console.error(error);
            status("Could not load the model loader. Check your internet connection.");
        }
    });

    panel.style.display = "grid";
    panel.style.gap = "10px";
    panel.style.padding = "12px";
    panel.style.background = "#101422";
    panel.style.border = "1px solid rgba(255,255,255,0.1)";
    panel.style.borderRadius = "10px";

    panel.append(info, select, file, button);
    assetLibraryMount.appendChild(panel);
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

// ---------------------------------------------------------
// STORY ACTION DETECTION
// ---------------------------------------------------------

function getAction(description, type) {
    const text = description.toLowerCase();

    if (/carv|sculpt|chisel|hammer/.test(text)) return "carve";
    if (/carry|transport|lift|move stone|stone block/.test(text)) return "carry";
    if (/pray|worship|prayer/.test(text)) return "pray";
    if (/arrive|enter|approach|march|travel|walk|move/.test(text)) return "walk";
    if (/celebrat|festival|dance/.test(text)) return "celebrate";
    if (/battle|fight|attack/.test(text)) return "battle";
    if (/consecration|kumbabhishekam/.test(text)) return "ceremony";

    if (type === "construction") return "carry";
    if (type === "army") return "battle";
    if (type === "consecration") return "ceremony";

    return "walk";
}

// ---------------------------------------------------------
// WORLD BUILDER
// ---------------------------------------------------------

function buildWorld(sceneData) {
    if (!worldScene) return;

    if (world) {
        worldScene.remove(world);
    }

    world = new THREE.Group();
    worldScene.add(world);

    const description = sceneData.description || "";
    const text = description.toLowerCase();
    const type = sceneData.visualType || detectType(description);
    const action = getAction(description, type);

    const actors = [];

    createTerrain(world);

    // Sky and distant environment
    actors.push(createCloud(world, -18, 20, -40, 2.5));
    actors.push(createCloud(world, 10, 22, -45, 3));
    actors.push(createCloud(world, 28, 18, -30, 2));

    for (let i = 0; i < 14; i++) {
        const side = i % 2 ? 1 : -1;

        createTree(
            world,
            side * (13 + Math.random() * 18),
            -35 + Math.random() * 60,
            0.8 + Math.random() * 0.6
        );
    }

    // RIVER
    if (type === "water") {
        actors.push(createRiver(world));
        createPaddyFields(world);
        createVillage(world);

        const boat = addBox(
            world, 5, 0.5, 1.3,
            material("#75462c"),
            -8, 0.4, -12
        );

        boat.userData.isBoat = true;
        actors.push(boat);
    }

    // VILLAGE
    else if (type === "village") {
        createPaddyFields(world);
        createVillage(world);

        for (let i = 0; i < 5; i++) {
            actors.push(createHuman(
                world,
                -9 + i * 3,
                5,
                {
                    cloth: i % 2 ? "#a76c35" : "#b98b48",
                    action: "walk",
                    travelDistance: 10
                }
            ));
        }
    }

    // CITY
    else if (type === "city") {
        createVillage(world);
        createPalace(world);
    }

    // KINGDOM
    else if (type === "kingdom") {
        createPalace(world);
        createTemple(world, -16, -28, 0.65);

        const king = addUploadedModel(world, "king", 0, 0, 5, 1)
            || createKing(world, 0, 5);

        king.userData.startPosition = new THREE.Vector3(0, 0, 5);
        king.userData.travelDistance = 10;
        actors.push(king);

        for (let i = 0; i < 5; i++) {
            actors.push(createHuman(
                world,
                -7 + i * 3.5,
                9,
                { cloth: "#a96e35" }
            ));
        }
    }

    // TEMPLE / CONSECRATION
    else if (type === "temple" || type === "consecration") {
        addUploadedModel(world, "temple", 0, 0, -18, 1)
            || createTemple(world, 0, -18, 1.1);

        const king = addUploadedModel(world, "king", 7, 0, 3, 1)
            || createKing(world, 7, 3);

        king.userData.startPosition = new THREE.Vector3(7, 0, 3);
        king.userData.travelDistance = 6;
        actors.push(king);

        for (let i = 0; i < 6; i++) {
            actors.push(createHuman(
                world,
                -8 + i * 2.5,
                7,
                { cloth: "#a56b37" }
            ));
        }

        if (type === "consecration") {
            for (let i = 0; i < 8; i++) {
                addCylinder(
                    world,
                    0.04, 0.05, 9,
                    material("#b58b42"),
                    -12 + i * 3.5,
                    4.5,
                    5
                );

                addBox(
                    world,
                    1.2, 0.8, 0.06,
                    material("#a82e25"),
                    -11.4 + i * 3.5,
                    8.7,
                    5
                );
            }
        }
    }

    // TEMPLE CONSTRUCTION
    else if (type === "construction") {
        addUploadedModel(world, "temple", 0, 0, -18, 0.8)
            || createTemple(world, 0, -18, 0.75);

        for (let i = 0; i < 10; i++) {
            const stone = addBox(
                world,
                2.2, 1.15, 1.7,
                material("#77736c", 1),
                -9 + (i % 5) * 4,
                0.58,
                5 + Math.floor(i / 5) * 3
            );

            stone.userData.isStone = true;
            actors.push(stone);
        }

        for (let i = 0; i < 7; i++) {
            const worker = addUploadedModel(
                world,
                "worker",
                -8 + i * 2.4,
                0,
                8,
                0.9
            ) || createHuman(
                world,
                -8 + i * 2.4,
                8,
                {
                    cloth: i % 2 ? "#a85e32" : "#c39b53",
                    action,
                    travelDistance: 5
                }
            );

            worker.userData.startPosition = worker.position.clone();
            worker.userData.travelDistance = 5;
            actors.push(worker);
        }

        const elephant = addUploadedModel(world, "elephant", 10, 0, 5, 1)
            || createElephant(world, 10, 5, 0.9);

        elephant.userData.isElephant = elephant.userData.isElephant || false;
        elephant.userData.startPosition = elephant.position.clone();
        elephant.userData.travelDistance = 7;
        actors.push(elephant);
    }

    // ARMY
    else if (type === "army") {
        createVillage(world);

        const king = addUploadedModel(world, "king", 0, 0, 8, 1)
            || createKing(world, 0, 8);

        king.userData.startPosition = king.position.clone();
        king.userData.travelDistance = 12;
        actors.push(king);

        for (let i = 0; i < 3; i++) {
            const elephant = addUploadedModel(
                world,
                "elephant",
                -10 + i * 10,
                0,
                1,
                0.9
            ) || createElephant(world, -10 + i * 10, 1, 0.9);

            elephant.userData.startPosition = elephant.position.clone();
            elephant.userData.travelDistance = 10;
            actors.push(elephant);
        }

        for (let i = 0; i < 7; i++) {
            actors.push(createHuman(
                world,
                -9 + i * 3,
                12,
                {
                    cloth: "#873b29",
                    travelDistance: 12
                }
            ));
        }
    }

    // FOREST
    else if (type === "forest") {
        for (let i = 0; i < 45; i++) {
            createTree(
                world,
                (Math.random() - 0.5) * 65,
                (Math.random() - 0.5) * 75,
                0.8 + Math.random()
            );
        }
    }

    // MOUNTAIN
    else if (type === "mountain") {
        for (let i = 0; i < 7; i++) {
            const mountain = addMesh(
                world,
                new THREE.ConeGeometry(10 + Math.random() * 5, 20 + Math.random() * 8, 7),
                material("#71817d"),
                -36 + i * 12,
                8,
                -40
            );

            mountain.rotation.y = Math.random();
        }
    }

    // DEFAULT
    else {
        createPaddyFields(world);
        createVillage(world);
    }

    // ADD STORY-RELEVANT CHARACTERS
    if (/elephant/.test(text) && type !== "army" && type !== "construction") {
        const elephant = addUploadedModel(world, "elephant", -7, 0, 4, 1)
            || createElephant(world, -7, 4, 1);

        elephant.userData.startPosition = elephant.position.clone();
        actors.push(elephant);
    }

    if (/sculptor|artisan|worker|carving/.test(text) && type !== "construction") {
        for (let i = 0; i < 3; i++) {
            actors.push(createHuman(
                world,
                -5 + i * 4,
                7,
                {
                    cloth: "#a56b37",
                    action: "carve"
                }
            ));
        }
    }

    // Actor metadata for animation
    actors.forEach(actor => {
        if (actor.userData.isPerson && !actor.userData.startPosition) {
            actor.userData.startPosition = actor.position.clone();
        }

        if (actor.userData.isElephant && !actor.userData.startPosition) {
            actor.userData.startPosition = actor.position.clone();
        }
    });

    // Camera composition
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

    world.userData.baseCamera = new THREE.Vector3(...cameraPosition);
    world.userData.target = new THREE.Vector3(...target);
    world.userData.actors = actors;
    world.userData.sceneType = type;
    world.userData.action = action;
}

// ---------------------------------------------------------
// CAMERA DIRECTOR
// ---------------------------------------------------------

function getShotForProgress(progress, sceneData) {
    const selected = sceneData.camera && sceneData.camera !== "auto"
        ? sceneData.camera
        : getCameraMode();

    if (selected !== "auto") return selected;

    const sequence = SHOT_SEQUENCE;
    const index = Math.min(
        Math.floor(progress * sequence.length),
        sequence.length - 1
    );

    return sequence[index];
}

function cameraShot(shot, progress, base, target, elapsed) {
    const p = smooth(progress);

    const targetVector = target.clone();
    let position = base.clone();

    switch (shot) {
        case "drone":
            position.set(
                lerp(-25, 20, p),
                38,
                lerp(35, -12, p)
            );
            targetVector.set(0, 0, -10);
            break;

        case "wide":
            position.set(0, 19, 43);
            targetVector.set(0, 5, -12);
            break;

        case "close":
            position.set(
                lerp(9, 3, p),
                lerp(5, 4, p),
                lerp(12, 7, p)
            );
            targetVector.set(0, 2.5, 3);
            break;

        case "low":
            position.set(
                lerp(-13, -7, p),
                2.5,
                lerp(15, 9, p)
            );
            targetVector.set(0, 9, -12);
            break;

        case "tracking":
            position.set(
                lerp(-13, 13, p),
                7,
                lerp(12, 5, p)
            );
            targetVector.set(
                lerp(-5, 5, p),
                2.5,
                0
            );
            break;

        case "orbit": {
            const angle = progress * Math.PI * 2;
            position.set(
                Math.cos(angle) * 23,
                11 + Math.sin(angle * 0.5) * 2,
                Math.sin(angle) * 23
            );
            targetVector.set(0, 4, -5);
            break;
        }

        case "overShoulder":
            position.set(-3, 5, 8);
            targetVector.set(0, 3, -12);
            break;

        default:
            position.copy(base);
            position.x += Math.sin(elapsed * 0.18) * 0.4;
            targetVector.copy(target);
    }

    camera.position.lerp(position, 0.16);
    camera.lookAt(targetVector);
}

// ---------------------------------------------------------
// CHARACTER LOCOMOTION
// ---------------------------------------------------------

function animateActors(elapsed, progress) {
    if (!world) return;

    const actors = world.userData.actors || [];
    const action = world.userData.action || "walk";

    actors.forEach(actor => {
        const data = actor.userData;
        const phase = data.phase || 0;

        if (data.isCloud) {
            actor.position.x = data.startX + Math.sin(elapsed * 0.08) * 3;
        }

        if (data.isPerson) {
            const walkCycle = elapsed * 5 + phase;
            const movement = Math.sin(walkCycle);

            const start = data.startPosition || actor.position;

            if (data.walking && data.travelDistance) {
                const distance = Math.sin(progress * Math.PI) * data.travelDistance;

                actor.position.x = start.x + distance * (data.travelDirection || 1);
                actor.position.z = start.z - progress * data.travelDistance * 0.5;
            }

            if (data.leftArm) {
                data.leftArm.rotation.x = movement * 0.25;
                data.leftArm.rotation.z = action === "carve"
                    ? Math.sin(elapsed * 7) * 0.65
                    : movement * 0.25;
            }

            if (data.rightArm) {
                data.rightArm.rotation.x = -movement * 0.25;
                data.rightArm.rotation.z = action === "carve"
                    ? -Math.abs(Math.sin(elapsed * 7)) * 0.7
                    : -movement * 0.25;
            }

            if (data.leftLeg) {
                data.leftLeg.rotation.x = movement * 0.45;
            }

            if (data.rightLeg) {
                data.rightLeg.rotation.x = -movement * 0.45;
            }

            if (data.walking) {
                actor.position.y = Math.abs(movement) * 0.08;
            }

            if (data.isKing) {
                actor.rotation.y = Math.sin(elapsed * 0.35) * 0.08;
            }

            if (action === "pray") {
                if (data.leftArm) data.leftArm.rotation.z = -0.9;
                if (data.rightArm) data.rightArm.rotation.z = 0.9;
            }
        }

        if (data.isElephant) {
            const movement = Math.sin(elapsed * 2 + phase);

            if (data.legs) {
                data.legs.forEach((leg, index) => {
                    leg.rotation.x = Math.sin(
                        elapsed * 2.2 + phase + index * Math.PI
                    ) * 0.3;
                });
            }

            if (data.trunk) {
                data.trunk.rotation.x = -0.3 + movement * 0.18;
            }

            if (data.startPosition && data.travelDistance) {
                actor.position.x = data.startPosition.x
                    + Math.sin(progress * Math.PI) * data.travelDistance;
            }
        }

        if (data.isWater && actor.material) {
            actor.material.roughness = 0.12 + Math.sin(elapsed * 1.2) * 0.025;
        }

        if (data.isBoat) {
            actor.position.x = -8 + Math.sin(elapsed * 0.3) * 4;
            actor.position.y = 0.4 + Math.sin(elapsed * 1.4) * 0.08;
        }
    });
}

// ---------------------------------------------------------
// THREE.JS INITIALIZATION
// ---------------------------------------------------------

function init3D() {
    if (!THREE) {
        status("Three.js library not found. Check the HTML script.");
        return false;
    }

    if (renderer) {
        resizeRenderer();
        return true;
    }

    worldScene = new THREE.Scene();
    worldScene.background = new THREE.Color("#a9c2d0");
    worldScene.fog = new THREE.FogExp2("#a9c2d0", 0.0022);

    camera = new THREE.PerspectiveCamera(42, 9 / 16, 0.1, 500);
    camera.position.set(0, 16, 32);

    const quality = getQuality();

    renderer = new THREE.WebGLRenderer({
        antialias: quality !== "performance",
        alpha: false,
        preserveDrawingBuffer: true,
        powerPreference: "high-performance"
    });

    const pixelLimit = quality === "high" ? 2 : quality === "performance" ? 1 : 1.5;

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, pixelLimit));
    renderer.shadowMap.enabled = quality !== "performance";
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;

    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    worldScene.add(new THREE.HemisphereLight("#dcecff", "#66513b", 2));

    const sun = new THREE.DirectionalLight("#ffe1b2", 3.5);
    sun.position.set(-25, 45, 25);
    sun.castShadow = true;
    sun.shadow.mapSize.set(quality === "high" ? 2048 : 1024, quality === "high" ? 2048 : 1024);
    sun.shadow.camera.left = -60;
    sun.shadow.camera.right = 60;
    sun.shadow.camera.top = 60;
    sun.shadow.camera.bottom = -60;
    sun.shadow.bias = -0.00015;
    worldScene.add(sun);

    const fill = new THREE.DirectionalLight("#b7d8ef", 1);
    fill.position.set(25, 18, -25);
    worldScene.add(fill);

    const warm = new THREE.PointLight("#ffb96e", 0.5, 100);
    warm.position.set(0, 12, 10);
    worldScene.add(warm);

    resizeRenderer();
    createModelUploadUI();

    buildWorld({
        visualType: "village",
        description: "Ancient village"
    });

    renderer.render(worldScene, camera);
    return true;
}

function resizeRenderer() {
    if (!renderer || !camera) return;

    const size = dimensions(false);

    camera.aspect = size.width / size.height;
    camera.updateProjectionMatrix();

    const quality = getQuality();
    const scale = quality === "high" ? 1 : quality === "performance" ? 0.65 : 0.8;

    renderer.setSize(
        Math.round(size.width * scale),
        Math.round(size.height * scale),
        false
    );

    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
}

// ---------------------------------------------------------
// 3D FRAME RENDERER
// ---------------------------------------------------------

function render3D(sceneData, progress, elapsed) {
    if (!renderer || !worldScene || !camera) return;

    if (activeScene !== sceneData) {
        activeScene = sceneData;
        buildWorld(sceneData);
    }

    if (!world) return;

    const base = world.userData.baseCamera;
    const target = world.userData.target;

    const shot = getShotForProgress(progress, sceneData);

    cameraShot(shot, progress, base, target, elapsed);
    animateActors(elapsed, progress);

    renderer.render(worldScene, camera);
}

// ---------------------------------------------------------
// DRAW SCENE
// ---------------------------------------------------------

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

        draw2DScene(scene, progress, elapsed);
    }
}

// ---------------------------------------------------------
// PLAYBACK ENGINE
// ---------------------------------------------------------

function stopAnimation() {
    playing = false;

    if (frame !== null) {
        cancelAnimationFrame(frame);
        frame = null;
    }
}

function getPlaybackPosition(elapsed, total) {
    const perScene = total / scenes.length;
    const index = Math.min(
        Math.floor(elapsed / perScene),
        scenes.length - 1
    );

    const progress = clamp((elapsed - index * perScene) / perScene, 0, 1);

    return {
        index,
        progress,
        perScene
    };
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

        const position = getPlaybackPosition(elapsed, total);

        drawScene(
            scenes[position.index],
            position.progress,
            elapsed / 1000
        );

        status(
            `Playing scene ${position.index + 1} of ${scenes.length}...`
        );

        frame = requestAnimationFrame(tick);
    }

    frame = requestAnimationFrame(tick);
    status("Playing cinematic preview...");
}

function stopPreview() {
    const wasExporting = mode === "export";

    stopAnimation();

    if (wasExporting && recorder && recorder.state !== "inactive") {
        status("Stopping video recording...");
        recorder.stop();
        return;
    }

    mode = "idle";

    if (scenes.length) {
        drawScene(scenes[0], 0, 0);
    } else {
        draw2DBackground();
    }

    status("Animation stopped.");
}

// ---------------------------------------------------------
// VIDEO EXPORT
// ---------------------------------------------------------

function supportedMimeType() {
    if (!window.MediaRecorder) return "";

    const types = [
        "video/webm;codecs=vp9",
        "video/webm;codecs=vp8",
        "video/webm"
    ];

    return types.find(type => MediaRecorder.isTypeSupported(type)) || "";
}

function cleanupRecording() {
    if (stream) {
        stream.getTracks().forEach(track => track.stop());
        stream = null;
    }

    recorder = null;
    chunks = [];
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
        cleanupRecording();
        status("Could not start video recording.");
        return;
    }

    recorder.ondataavailable = event => {
        if (event.data && event.data.size) {
            chunks.push(event.data);
        }
    };

    recorder.onerror = error => {
        console.error(error);
        stopAnimation();
        mode = "idle";
        cleanupRecording();

        exportBtn.disabled = false;
        exportBtn.textContent = "Generate Video";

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

            drawScene(
                scenes[scenes.length - 1],
                1,
                total / 1000
            );

            if (recorder && recorder.state !== "inactive") {
                recorder.stop();
            }

            return;
        }

        const position = getPlaybackPosition(elapsed, total);

        drawScene(
            scenes[position.index],
            position.progress,
            elapsed / 1000
        );

        status(
            `Generating video... ${Math.floor(elapsed / total * 100)}%`
        );

        frame = requestAnimationFrame(recordTick);
    }

    frame = requestAnimationFrame(recordTick);

    status(use3D
        ? "Generating cinematic 3D video..."
        : "Generating 2D video..."
    );
}

// ---------------------------------------------------------
// EVENT LISTENERS
// ---------------------------------------------------------

generateScenesBtn.addEventListener("click", createScenes);
addSceneBtn.addEventListener("click", addScene);
previewBtn.addEventListener("click", playAnimation);
stopBtn.addEventListener("click", stopPreview);
exportBtn.addEventListener("click", exportVideo);

styleInput.addEventListener("change", () => {
    if (mode === "export") {
        status("Stop the current export before changing style.");
        return;
    }

    stopAnimation();
    mode = "idle";
    activeScene = null;

    if (is3D()) {
        if (!init3D()) return;

        canvas.style.display = "none";
        container.style.display = "block";

        if (scenes.length) {
            drawScene(scenes[0], 0, 0);
        }

        status("Cinematic 3D mode selected.");
    } else {
        container.style.display = "none";
        canvas.style.display = "block";

        setCanvasSize(false);

        if (scenes.length) {
            drawScene(scenes[0], 0, 0);
        } else {
            draw2DBackground();
        }

        status("2D illustration mode selected.");
    }
});

ratioInput.addEventListener("change", () => {
    if (mode !== "idle") {
        status("Stop playback before changing video ratio.");
        return;
    }

    setCanvasSize(false);

    if (is3D() && renderer) {
        resizeRenderer();
        activeScene = null;
    }

    if (scenes.length) {
        drawScene(scenes[0], 0, 0);
    } else if (!is3D()) {
        draw2DBackground();
    }
});

qualityInput?.addEventListener("change", () => {
    if (mode !== "idle") {
        status("Stop playback before changing render quality.");
        return;
    }

    if (renderer) {
        renderer.dispose();
        renderer = null;
        worldScene = null;
        camera = null;
        world = null;
        activeScene = null;
        container.innerHTML = "";
    }

    if (is3D()) {
        init3D();

        if (scenes.length) {
            drawScene(scenes[0], 0, 0);
        }
    }

    status("Render quality updated.");
});

window.addEventListener("resize", () => {
    if (renderer) {
        resizeRenderer();
    }
});

// ---------------------------------------------------------
// START APPLICATION
// ---------------------------------------------------------

setCanvasSize(false);

if (is3D()) {
    if (init3D()) {
        canvas.style.display = "none";
        container.style.display = "block";
        status("Cinematic 3D engine initialized.");
    }
} else {
    canvas.style.display = "block";
    container.style.display = "none";
    draw2DBackground();
}

console.log("ANIMATION STUDIO - CINEMATIC STORY ENGINE LOADED");
