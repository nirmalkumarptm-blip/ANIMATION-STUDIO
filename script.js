
"use strict";

// ==========================================
// ANIMATION STUDIO - MAIN SYSTEM
// REALISTIC CINEMATIC 3D + 2D
// ==========================================

const canvas = document.getElementById("videoCanvas");
const ctx = canvas.getContext("2d");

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

const threeContainer = document.getElementById("clay3DContainer");

let scenes = [];
let animationFrame = null;
let startTime = 0;
let isPlaying = false;
let currentMode = "idle";

let recordedChunks = [];
let recorder = null;
let recordingStream = null;
let recordingMimeType = "";
let recordingExtension = "webm";

// ==========================================
// STATUS
// ==========================================

function updateStatus(message) {
    statusMessage.textContent = message;
}

function is3DMode() {
    return styleInput.value === "realistic3d";
}

// ==========================================
// VIDEO DIMENSIONS
// ==========================================

function getVideoDimensions() {
    const ratio = ratioInput.value;

    if (ratio === "16:9") {
        return { width: 1920, height: 1080 };
    }

    if (ratio === "1:1") {
        return { width: 1080, height: 1080 };
    }

    return { width: 1080, height: 1920 };
}

function setCanvasSize() {
    const size = getVideoDimensions();

    canvas.width = size.width;
    canvas.height = size.height;

    if (threeRenderer) {
        resize3DRenderer();
    }

    if (scenes.length) {
        drawScene(scenes[0], 0);
    } else {
        draw2DBackground();
    }
}

// ==========================================
// PROMPT SPLITTER
// ==========================================

function splitPrompt(text, count) {
    const cleanText = text.replace(/\s+/g, " ").trim();

    if (!cleanText) return [];

    const sentences = cleanText.match(/[^.!?]+[.!?]?/g) || [cleanText];

    const parts = sentences.map(item => item.trim()).filter(Boolean);

    if (parts.length >= count) {
        const result = [];

        for (let i = 0; i < count; i++) {
            const start = Math.floor(i * parts.length / count);
            const end = Math.floor((i + 1) * parts.length / count);

            result.push(parts.slice(start, end).join(" "));
        }

        return result;
    }

    const words = cleanText.split(" ");
    const result = [];

    for (let i = 0; i < count; i++) {
        const start = Math.floor(i * words.length / count);
        const end = Math.floor((i + 1) * words.length / count);

        const part = words.slice(start, end).join(" ");

        if (part) result.push(part);
    }

    return result;
}

// ==========================================
// VISUAL DETECTION
// ==========================================

function detectVisualType(description) {
    const text = description.toLowerCase();

    if (/temple|mandir|gopuram|shrine|worship|shiva|rajarajeswaram/.test(text)) {
        return "temple";
    }

    if (/king|raja|chola|emperor|palace|royal|court/.test(text)) {
        return "kingdom";
    }

    if (/elephant|army|soldier|warrior|battle/.test(text)) {
        return "army";
    }

    if (/village|farm|farmer|hut|rural|countryside/.test(text)) {
        return "village";
    }

    if (/forest|jungle|tree|wildlife|woodland/.test(text)) {
        return "forest";
    }

    if (/mountain|hill|valley|peak|waterfall/.test(text)) {
        return "mountain";
    }

    if (/city|town|street|building|traffic|urban/.test(text)) {
        return "city";
    }

    if (/river|cauvery|kaveri|lake|ocean|sea|beach|boat/.test(text)) {
        return "water";
    }

    return "nature";
}

// ==========================================
// CREATE SCENES
// ==========================================

function createScenesFromText() {
    const prompt = promptInput.value.trim();

    if (!prompt) {
        updateStatus("Please enter your video story first.");
        promptInput.focus();
        return;
    }

    stopAnimation();

    const count = Number(sceneCountInput.value);
    const parts = splitPrompt(prompt, count);

    scenes = parts.map((description, index) => ({
        id: Date.now() + index,
        title: index === 0
            ? titleInput.value.trim() || "Introduction"
            : `Scene ${index + 1}`,
        description,
        visualType: detectVisualType(description),
        image: null
    }));

    renderScenes();
    drawScene(scenes[0], 0);

    updateStatus(scenes.length + " scenes created successfully.");
}

// ==========================================
// ADD SCENE
// ==========================================

function addScene() {
    scenes.push({
        id: Date.now() + Math.random(),
        title: "New Scene",
        description: "",
        visualType: "nature",
        image: null
    });

    renderScenes();
    updateStatus("New scene added.");
}

// ==========================================
// RENDER SCENE LIST
// ==========================================

function renderScenes() {
    sceneList.innerHTML = "";

    scenes.forEach((scene, index) => {
        const card = document.createElement("div");
        card.className = "scene-card";

        const heading = document.createElement("h3");
        heading.textContent = `SCENE ${index + 1}`;

        const titleGroup = document.createElement("div");
        titleGroup.className = "form-group";

        const titleLabel = document.createElement("label");
        titleLabel.textContent = "Scene Title";

        const titleField = document.createElement("input");
        titleField.type = "text";
        titleField.value = scene.title;

        titleField.addEventListener("input", () => {
            scene.title = titleField.value;
        });

        titleGroup.append(titleLabel, titleField);

        const descriptionGroup = document.createElement("div");
        descriptionGroup.className = "form-group";

        const descriptionLabel = document.createElement("label");
        descriptionLabel.textContent = "Scene Description";

        const descriptionField = document.createElement("textarea");
        descriptionField.value = scene.description;

        descriptionField.addEventListener("input", () => {
            scene.description = descriptionField.value;
            scene.visualType = detectVisualType(scene.description);
        });

        descriptionGroup.append(descriptionLabel, descriptionField);

        const imageGroup = document.createElement("div");
        imageGroup.className = "form-group";

        const imageLabel = document.createElement("label");
        imageLabel.textContent = "Upload Illustration (Optional)";

        const imageField = document.createElement("input");
        imageField.type = "file";
        imageField.accept = "image/*";

        imageField.addEventListener("change", () => {
            const file = imageField.files[0];

            if (!file) return;

            const reader = new FileReader();

            reader.onload = () => {
                const image = new Image();

                image.onload = () => {
                    scene.image = image;
                    updateStatus(`Scene ${index + 1} illustration loaded.`);
                };

                image.src = reader.result;
            };

            reader.readAsDataURL(file);
        });

        imageGroup.append(imageLabel, imageField);

        const removeButton = document.createElement("button");
        removeButton.type = "button";
        removeButton.className = "remove-btn";
        removeButton.textContent = "Remove Scene";

        removeButton.addEventListener("click", () => {
            stopAnimation();

            scenes = scenes.filter(item => item.id !== scene.id);

            renderScenes();

            if (scenes.length) {
                drawScene(scenes[0], 0);
            } else {
                draw2DBackground();
            }

            updateStatus("Scene removed.");
        });

        card.append(
            heading,
            titleGroup,
            descriptionGroup,
            imageGroup,
            removeButton
        );

        sceneList.appendChild(card);
    });
}

// ==========================================
// 2D BACKGROUND
// ==========================================

function draw2DBackground() {
    const width = canvas.width;
    const height = canvas.height;

    const gradient = ctx.createLinearGradient(0, 0, 0, height);

    gradient.addColorStop(0, "#18243b");
    gradient.addColorStop(1, "#b76b43");

    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);

    ctx.fillStyle = "rgba(255,221,145,0.9)";
    ctx.beginPath();
    ctx.arc(width * 0.78, height * 0.23, Math.min(width, height) * 0.08, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "rgba(35,45,47,0.45)";
    ctx.beginPath();
    ctx.moveTo(0, height * 0.63);
    ctx.quadraticCurveTo(width * 0.25, height * 0.48, width * 0.5, height * 0.63);
    ctx.quadraticCurveTo(width * 0.75, height * 0.78, width, height * 0.59);
    ctx.lineTo(width, height);
    ctx.lineTo(0, height);
    ctx.fill();
}

// ==========================================
// 2D SIMPLE SCENE DRAWING
// ==========================================

function draw2DEnvironment(type) {
    const w = canvas.width;
    const h = canvas.height;

    if (type === "water") {
        ctx.fillStyle = "#267caa";
        ctx.fillRect(0, h * 0.48, w, h * 0.52);

        ctx.fillStyle = "#8bd5e8";

        for (let i = 0; i < 8; i++) {
            ctx.fillRect(w * 0.1, h * (0.55 + i * 0.045), w * 0.35, 8);
            ctx.fillRect(w * 0.58, h * (0.55 + i * 0.045), w * 0.25, 8);
        }

        return;
    }

    if (type === "temple" || type === "kingdom") {
        ctx.fillStyle = "#6b4930";
        ctx.fillRect(w * 0.25, h * 0.65, w * 0.5, h * 0.25);

        ctx.fillStyle = "#bd8950";

        for (let i = 0; i < 7; i++) {
            const tierWidth = w * (0.43 - i * 0.045);
            const y = h * (0.65 - i * 0.055);

            ctx.beginPath();
            ctx.moveTo(w / 2 - tierWidth / 2, y);
            ctx.lineTo(w / 2 + tierWidth / 2, y);
            ctx.lineTo(w / 2 + tierWidth / 2 - 20, y - h * 0.045);
            ctx.lineTo(w / 2 - tierWidth / 2 + 20, y - h * 0.045);
            ctx.closePath();
            ctx.fill();
        }

        return;
    }

    if (type === "forest" || type === "nature" || type === "village") {
        ctx.fillStyle = "#467d42";
        ctx.fillRect(0, h * 0.68, w, h * 0.32);

        for (let i = 0; i < 7; i++) {
            const x = w * (i / 6);

            ctx.fillStyle = "#704b32";
            ctx.fillRect(x - 15, h * 0.48, 30, h * 0.22);

            ctx.fillStyle = "#397b47";
            ctx.beginPath();
            ctx.arc(x, h * 0.46, h * 0.08, 0, Math.PI * 2);
            ctx.fill();
        }

        return;
    }

    if (type === "mountain") {
        ctx.fillStyle = "#718b9d";
        ctx.beginPath();
        ctx.moveTo(0, h * 0.75);
        ctx.lineTo(w * 0.3, h * 0.2);
        ctx.lineTo(w * 0.52, h * 0.75);
        ctx.fill();

        ctx.fillStyle = "#536f83";
        ctx.beginPath();
        ctx.moveTo(w * 0.35, h * 0.75);
        ctx.lineTo(w * 0.7, h * 0.12);
        ctx.lineTo(w, h * 0.75);
        ctx.fill();

        return;
    }

    ctx.fillStyle = "#6caa70";
    ctx.fillRect(0, h * 0.68, w, h * 0.32);
}

// ==========================================
// 2D TEXT
// ==========================================

function draw2DText(scene) {
    const width = canvas.width;
    const height = canvas.height;

    const panelY = height * 0.79;
    const panelHeight = height * 0.18;

    ctx.fillStyle = "rgba(12,15,24,0.82)";
    ctx.fillRect(0, panelY, width, panelHeight);

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    const fontScale = Math.min(width, height) / 1080;

    ctx.fillStyle = "#f6d58c";
    ctx.font = `bold ${Math.max(16, 42 * fontScale)}px Georgia`;

    ctx.fillText(
        scene.title || "ANIMATION STUDIO",
        width / 2,
        panelY + panelHeight * 0.28,
        width * 0.88
    );

    ctx.fillStyle = "#ffffff";
    ctx.font = `${Math.max(12, 25 * fontScale)}px Arial`;

    ctx.fillText(
        scene.description || "",
        width / 2,
        panelY + panelHeight * 0.62,
        width * 0.85
    );
}

// ==========================================
// 2D SCENE RENDER
// ==========================================

function draw2DScene(scene, progress = 0) {
    draw2DBackground();

    if (scene.image && scene.image.complete && scene.image.naturalWidth > 0) {
        const image = scene.image;

        const scale = Math.max(
            canvas.width / image.width,
            canvas.height / image.height
        );

        const imageWidth = image.width * scale;
        const imageHeight = image.height * scale;

        ctx.drawImage(
            image,
            (canvas.width - imageWidth) / 2,
            (canvas.height - imageHeight) / 2,
            imageWidth,
            imageHeight
        );
    } else {
        draw2DEnvironment(scene.visualType || "nature");
    }

    draw2DText(scene);
}

// ==========================================
// THREE.JS REALISTIC 3D SYSTEM
// ==========================================

let threeScene = null;
let threeCamera = null;
let threeRenderer = null;
let threeWorld = null;
let threeAnimationId = null;
let threeClock = null;

let active3DScene = null;
let active3DProgress = 0;

const THREE_AVAILABLE = typeof THREE !== "undefined";

// ==========================================
// MATERIAL HELPERS
// ==========================================

function makeMaterial(color, roughness = 0.9, metalness = 0) {
    return new THREE.MeshStandardMaterial({
        color,
        roughness,
        metalness
    });
}

function addBox(parent, width, height, depth, material, x, y, z) {
    const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(width, height, depth),
        material
    );

    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;

    parent.add(mesh);

    return mesh;
}

function addSphere(parent, radius, material, x, y, z, scaleX = 1, scaleY = 1, scaleZ = 1) {
    const mesh = new THREE.Mesh(
        new THREE.SphereGeometry(radius, 24, 20),
        material
    );

    mesh.position.set(x, y, z);
    mesh.scale.set(scaleX, scaleY, scaleZ);
    mesh.castShadow = true;

    parent.add(mesh);

    return mesh;
}

// ==========================================
// TREE MODEL
// ==========================================

function createTree(parent, x, z, size = 1) {
    const tree = new THREE.Group();

    const trunkMaterial = makeMaterial("#65402b");
    const leavesMaterial = makeMaterial("#315d36");

    const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.12 * size, 0.2 * size, 1.7 * size, 12),
        trunkMaterial
    );

    trunk.position.y = 0.85 * size;
    trunk.castShadow = true;
    tree.add(trunk);

    const leaves = new THREE.Mesh(
        new THREE.SphereGeometry(0.85 * size, 20, 16),
        leavesMaterial
    );

    leaves.position.y = 1.9 * size;
    leaves.scale.set(1, 1.15, 0.9);
    leaves.castShadow = true;
    tree.add(leaves);

    tree.position.set(x, 0, z);
    parent.add(tree);

    return tree;
}

// ==========================================
// ANCIENT SOUTH INDIAN HOUSE
// ==========================================

function createAncientHouse(parent, x, z, size = 1) {
    const house = new THREE.Group();

    const wallMaterial = makeMaterial("#c7a477");
    const roofMaterial = makeMaterial("#75412e");
    const darkMaterial = makeMaterial("#38251c");

    addBox(
        house,
        2.3 * size,
        1.7 * size,
        1.9 * size,
        wallMaterial,
        0,
        0.85 * size,
        0
    );

    const roof = new THREE.Mesh(
        new THREE.ConeGeometry(1.65 * size, 1.1 * size, 4),
        roofMaterial
    );

    roof.position.y = 2.15 * size;
    roof.rotation.y = Math.PI / 4;
    roof.castShadow = true;
    house.add(roof);

    addBox(
        house,
        0.55 * size,
        1.1 * size,
        0.08 * size,
        darkMaterial,
        0,
        0.55 * size,
        0.97 * size
    );

    house.position.set(x, 0, z);
    parent.add(house);

    return house;
}

// ==========================================
// CHOLA TEMPLE MODEL
// ==========================================

function createCholaTemple(parent, x = 0, z = -12, scale = 1) {
    const temple = new THREE.Group();

    const granite = makeMaterial("#96765b", 0.95);
    const graniteDark = makeMaterial("#73563f", 0.95);
    const gold = makeMaterial("#c49a43", 0.65, 0.25);

    // Temple base
    addBox(
        temple,
        7 * scale,
        0.8 * scale,
        5 * scale,
        graniteDark,
        0,
        0.4 * scale,
        0
    );

    addBox(
        temple,
        6.2 * scale,
        0.4 * scale,
        4.4 * scale,
        granite,
        0,
        0.95 * scale,
        0
    );

    // Main sanctum
    addBox(
        temple,
        4.3 * scale,
        3.2 * scale,
        3.8 * scale,
        graniteDark,
        0,
        2.7 * scale,
        -0.2 * scale
    );

    // Door
    const doorMaterial = makeMaterial("#38241b");

    addBox(
        temple,
        1.1 * scale,
        2.3 * scale,
        0.12 * scale,
        doorMaterial,
        0,
        2.1 * scale,
        1.76 * scale
    );

    // Pillars
    const pillarMaterial = makeMaterial("#b2936a");

    for (let xPos of [-2.5, -1.7, 1.7, 2.5]) {
        const pillar = new THREE.Mesh(
            new THREE.CylinderGeometry(
                0.16 * scale,
                0.2 * scale,
                2.4 * scale,
                12
            ),
            pillarMaterial
        );

        pillar.position.set(xPos * scale, 1.8 * scale, 2.1 * scale);
        pillar.castShadow = true;
        temple.add(pillar);
    }

    // Tower tiers
    for (let i = 0; i < 9; i++) {
        const width = (5.1 - i * 0.47) * scale;
        const height = 0.68 * scale;

        const tier = new THREE.Mesh(
            new THREE.BoxGeometry(width, height, width * 0.8),
            i % 2 === 0 ? granite : graniteDark
        );

        tier.position.y = (4.6 + i * 0.58) * scale;
        tier.castShadow = true;
        temple.add(tier);

        // Decorative tier details
        const line = new THREE.Mesh(
            new THREE.BoxGeometry(width * 1.04, 0.09 * scale, width * 0.84),
            gold
        );

        line.position.y = (4.27 + i * 0.58) * scale;
        temple.add(line);
    }

    // Temple crown
    const crown = new THREE.Mesh(
        new THREE.SphereGeometry(0.6 * scale, 20, 16),
        gold
    );

    crown.position.y = 10.2 * scale;
    crown.scale.set(1, 0.7, 1);
    temple.add(crown);

    // Top finial
    const finial = new THREE.Mesh(
        new THREE.ConeGeometry(0.28 * scale, 0.8 * scale, 12),
        gold
    );

    finial.position.y = 10.85 * scale;
    temple.add(finial);

    temple.position.set(x, 0, z);
    parent.add(temple);

    return temple;
}

// ==========================================
// RAJA RAJA CHOLA CHARACTER MODEL
// ==========================================

function createCholaKing(parent, x = 0, z = 2) {
    const king = new THREE.Group();

    const skin = makeMaterial("#a96e4c", 0.82);
    const gold = makeMaterial("#d4a33d", 0.55, 0.35);
    const cloth = makeMaterial("#a62f24", 0.9);
    const dark = makeMaterial("#211b18");
    const white = makeMaterial("#e8dfc7");

    // Feet
    addSphere(king, 0.22, skin, -0.27, 0.2, 0.05, 1.5, 0.6, 2);
    addSphere(king, 0.22, skin, 0.27, 0.2, 0.05, 1.5, 0.6, 2);

    // Legs / dhoti
    addBox(king, 0.85, 1.3, 0.5, white, 0, 0.85, 0);

    // Royal cloth
    addBox(king, 1.05, 0.35, 0.58, cloth, 0, 1.3, 0);

    // Body
    const body = addSphere(
        king,
        0.58,
        skin,
        0,
        2.05,
        0,
        1,
        1.2,
        0.7
    );

    // Chest ornaments
    const necklace = new THREE.Mesh(
        new THREE.TorusGeometry(0.42, 0.045, 8, 32, Math.PI),
        gold
    );

    necklace.position.set(0, 2.2, 0.39);
    necklace.rotation.x = Math.PI;
    king.add(necklace);

    // Head
    addSphere(king, 0.42, skin, 0, 3.05, 0, 0.9, 1.08, 0.85);

    // Hair
    addSphere(king, 0.43, dark, 0, 3.27, -0.05, 1, 0.5, 0.9);

    // Eyes
    const eyeMaterial = makeMaterial("#17120f");

    addSphere(king, 0.045, eyeMaterial, -0.15, 3.1, 0.36);
    addSphere(king, 0.045, eyeMaterial, 0.15, 3.1, 0.36);

    // Moustache
    const moustache = addSphere(
        king,
        0.12,
        dark,
        0,
        2.91,
        0.38,
        1.8,
        0.35,
        0.4
    );

    // Crown base
    const crownBase = new THREE.Mesh(
        new THREE.CylinderGeometry(0.31, 0.39, 0.25, 16),
        gold
    );

    crownBase.position.y = 3.48;
    king.add(crownBase);

    // Crown top
    const crownTop = new THREE.Mesh(
        new THREE.ConeGeometry(0.34, 0.75, 12),
        gold
    );

    crownTop.position.y = 3.95;
    king.add(crownTop);

    // Arms
    const armMaterial = skin;

    const leftArm = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.14, 0.8, 8, 12),
        armMaterial
    );

    leftArm.position.set(-0.68, 2.05, 0);
    leftArm.rotation.z = -0.5;
    king.add(leftArm);

    const rightArm = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.14, 0.8, 8, 12),
        armMaterial
    );

    rightArm.position.set(0.68, 2.05, 0);
    rightArm.rotation.z = 0.5;
    king.add(rightArm);

    // Arm jewellery
    const braceletLeft = new THREE.Mesh(
        new THREE.TorusGeometry(0.16, 0.045, 8, 16),
        gold
    );

    braceletLeft.position.set(-0.93, 1.85, 0);
    king.add(braceletLeft);

    const braceletRight = braceletLeft.clone();
    braceletRight.position.x = 0.93;
    king.add(braceletRight);

    king.position.set(x, 0, z);
    king.scale.setScalar(0.95);

    king.userData.leftArm = leftArm;
    king.userData.rightArm = rightArm;

    parent.add(king);

    return king;
}

// ==========================================
// ELEPHANT MODEL
// ==========================================

function createElephant(parent, x, z, size = 1) {
    const elephant = new THREE.Group();

    const grey = makeMaterial("#686d70", 0.98);
    const ivory = makeMaterial("#e6d7b9");

    addSphere(elephant, 0.8, grey, 0, 1.25, 0, 1.3, 0.9, 1.6);
    addSphere(elephant, 0.55, grey, 0, 1.65, 0.85, 1, 1, 0.9);

    // Trunk
    const trunk = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.18, 0.75, 8, 12),
        grey
    );

    trunk.position.set(0, 1.05, 1.35);
    trunk.rotation.x = -0.55;
    elephant.add(trunk);

    // Tusks
    [-1, 1].forEach(side => {
        const tusk = new THREE.Mesh(
            new THREE.ConeGeometry(0.1, 0.55, 12),
            ivory
        );

        tusk.position.set(side * 0.4, 1.35, 1.35);
        tusk.rotation.x = -Math.PI / 2;
        elephant.add(tusk);
    });

    // Legs
    for (const lx of [-0.48, 0.48]) {
        for (const lz of [-0.48, 0.48]) {
            const leg = new THREE.Mesh(
                new THREE.CylinderGeometry(0.17, 0.2, 0.85, 12),
                grey
            );

            leg.position.set(lx, 0.45, lz);
            elephant.add(leg);
        }
    }

    elephant.position.set(x, 0, z);
    elephant.scale.setScalar(size);

    parent.add(elephant);

    return elephant;
}

// ==========================================
// RIVER
// ==========================================

function createRiver(parent) {
    const riverMaterial = new THREE.MeshStandardMaterial({
        color: "#287f9e",
        roughness: 0.25,
        metalness: 0.1
    });

    const river = new THREE.Mesh(
        new THREE.PlaneGeometry(75, 24, 32, 16),
        riverMaterial
    );

    river.rotation.x = -Math.PI / 2;
    river.position.set(0, 0.035, -7);
    river.receiveShadow = true;

    parent.add(river);

    const bankMaterial = makeMaterial("#b29a65");

    const leftBank = new THREE.Mesh(
        new THREE.BoxGeometry(75, 0.35, 2.5),
        bankMaterial
    );

    leftBank.position.set(0, 0.05, 6);
    parent.add(leftBank);

    return river;
}

// ==========================================
// GREEN FIELDS
// ==========================================

function createFields(parent) {
    const soil = makeMaterial("#547b38");
    const crop = makeMaterial("#719b42");

    const field = new THREE.Mesh(
        new THREE.PlaneGeometry(100, 100),
        soil
    );

    field.rotation.x = -Math.PI / 2;
    field.position.y = -0.02;
    field.receiveShadow = true;

    parent.add(field);

    // Rice field rows
    for (let row = 0; row < 18; row++) {
        const line = new THREE.Mesh(
            new THREE.BoxGeometry(90, 0.025, 0.045),
            crop
        );

        line.position.set(0, 0.02, -35 + row * 4);
        parent.add(line);
    }
}

// ==========================================
// ANCIENT CHOLA CITY
// ==========================================

function createCholaCity(parent) {
    for (let i = 0; i < 12; i++) {
        const side = i % 2 === 0 ? -1 : 1;
        const x = side * (9 + Math.floor(i / 2) * 4);
        const z = -24 + Math.floor(i / 2) * 7;

        createAncientHouse(parent, x, z, 0.8 + (i % 3) * 0.12);
    }

    for (let i = 0; i < 10; i++) {
        const side = i % 2 === 0 ? -1 : 1;

        createTree(
            parent,
            side * (12 + Math.floor(i / 2) * 5),
            12 - Math.floor(i / 2) * 8,
            0.8 + (i % 3) * 0.2
        );
    }
}

// ==========================================
// CLOUDS
// ==========================================

function createCloud(parent, x, y, z, scale = 1) {
    const cloud = new THREE.Group();
    const material = new THREE.MeshStandardMaterial({
        color: "#ffffff",
        roughness: 1,
        transparent: true,
        opacity: 0.85
    });

    const parts = [
        [-0.7, 0, 0, 0.65],
        [0, 0.2, 0, 0.85],
        [0.7, 0, 0, 0.6],
        [0.1, -0.1, 0.35, 0.65]
    ];

    parts.forEach(([px, py, pz, size]) => {
        addSphere(
            cloud,
            size,
            material,
            px,
            py,
            pz,
            1.2,
            0.8,
            0.9
        );
    });

    cloud.position.set(x, y, z);
    cloud.scale.setScalar(scale);

    parent.add(cloud);

    return cloud;
}

// ==========================================
// BUILD 3D WORLD
// ==========================================

function build3DWorld(sceneData) {
    if (!threeScene) return;

    if (threeWorld) {
        threeScene.remove(threeWorld);
        dispose3DGroup(threeWorld);
    }

    threeWorld = new THREE.Group();
    threeScene.add(threeWorld);

    const type = sceneData.visualType || detectVisualType(sceneData.description);
    const description = (sceneData.description || "").toLowerCase();

    // Ground and landscape
    createFields(threeWorld);

    // River scene
    if (
        type === "water" ||
        /cauvery|kaveri|river|water/.test(description)
    ) {
        createRiver(threeWorld);
    }

    // Chola kingdom and village
    createCholaCity(threeWorld);

    // Temple scene
    if (
        type === "temple" ||
        /temple|rajarajeswaram|vimana|shiva/.test(description)
    ) {
        createCholaTemple(threeWorld, 0, -14, 1.05);
    }

    // Kingdom scene
    if (
        type === "kingdom" ||
        /king|raja|chola|emperor|palace/.test(description)
    ) {
        createCholaTemple(threeWorld, -9, -18, 0.75);
    }

    // Army / construction scene
    if (
        type === "army" ||
        /elephant|stone|granite|workers|sculptor|construction/.test(description)
    ) {
        createElephant(threeWorld, -4, 3, 1.15);
        createElephant(threeWorld, 4, 4, 1.0);
    }

    // Main character
    if (
        /raja|king|emperor|sculptor|worker|soldier|priest|chola/.test(description)
    ) {
        createCholaKing(threeWorld, 2.5, 4);
    }

    // More greenery
    for (let i = 0; i < 16; i++) {
        const side = i % 2 === 0 ? -1 : 1;

        createTree(
            threeWorld,
            side * (8 + Math.random() * 15),
            -30 + Math.random() * 48,
            0.8 + Math.random() * 0.65
        );
    }

    // Clouds
    createCloud(threeWorld, -12, 17, -35, 2.2);
    createCloud(threeWorld, 8, 19, -42, 2.6);
    createCloud(threeWorld, 22, 16, -25, 1.8);

    // Scene-specific camera position
    if (type === "temple") {
        threeCamera.position.set(12, 9, 22);
        threeCamera.lookAt(0, 5, -12);
    } else if (type === "water") {
        threeCamera.position.set(0, 17, 27);
        threeCamera.lookAt(0, 0, -12);
    } else if (type === "kingdom" || type === "army") {
        threeCamera.position.set(13, 8, 20);
        threeCamera.lookAt(0, 2, -12);
    } else {
        threeCamera.position.set(0, 17, 30);
        threeCamera.lookAt(0, 0, -10);
    }

    threeWorld.userData.baseCamera = threeCamera.position.clone();
    threeWorld.userData.baseTarget = new THREE.Vector3(0, 2, -10);
}

// ==========================================
// DISPOSE OLD 3D OBJECTS
// ==========================================

function dispose3DGroup(group) {
    group.traverse(object => {
        if (object.geometry) {
            object.geometry.dispose();
        }

        if (object.material) {
            if (Array.isArray(object.material)) {
                object.material.forEach(material => material.dispose());
            } else {
                object.material.dispose();
            }
        }
    });
}

// ==========================================
// INITIALIZE THREE.JS
// ==========================================

function init3D() {
    if (!THREE_AVAILABLE) {
        updateStatus("Three.js could not load. Check your internet connection.");
        return false;
    }

    if (!threeContainer) {
        updateStatus("3D preview container not found.");
        return false;
    }

    if (threeRenderer) {
        resize3DRenderer();
        return true;
    }

    threeScene = new THREE.Scene();

    threeScene.background = new THREE.Color("#b6c9d2");
    threeScene.fog = new THREE.FogExp2("#b6c9d2", 0.004);

    threeCamera = new THREE.PerspectiveCamera(
        45,
        9 / 16,
        0.1,
        300
    );

    threeCamera.position.set(0, 17, 30);
    threeCamera.lookAt(0, 0, -10);

    threeRenderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        preserveDrawingBuffer: true
    });

    threeRenderer.setPixelRatio(1);

    threeRenderer.shadowMap.enabled = true;
    threeRenderer.shadowMap.type = THREE.PCFSoftShadowMap;

    threeRenderer.outputColorSpace = THREE.SRGBColorSpace;
    threeRenderer.toneMapping = THREE.ACESFilmicToneMapping;
    threeRenderer.toneMappingExposure = 1.15;

    threeRenderer.domElement.style.width = "100%";
    threeRenderer.domElement.style.height = "100%";
    threeRenderer.domElement.style.display = "block";

    threeContainer.innerHTML = "";
    threeContainer.appendChild(threeRenderer.domElement);

    // Ambient light
    const ambient = new THREE.HemisphereLight(
        "#dceeff",
        "#6e573d",
        2.0
    );

    threeScene.add(ambient);

    // Sunlight
    const sunlight = new THREE.DirectionalLight("#ffe1ae", 3.2);

    sunlight.position.set(-20, 35, 15);
    sunlight.castShadow = true;

    sunlight.shadow.mapSize.width = 2048;
    sunlight.shadow.mapSize.height = 2048;

    sunlight.shadow.camera.left = -45;
    sunlight.shadow.camera.right = 45;
    sunlight.shadow.camera.top = 45;
    sunlight.shadow.camera.bottom = -45;

    threeScene.add(sunlight);

    // Soft fill light
    const fillLight = new THREE.DirectionalLight("#b7d5ee", 0.8);
    fillLight.position.set(20, 10, -20);

    threeScene.add(fillLight);

    threeClock = new THREE.Clock();

    resize3DRenderer();

    build3DWorld({
        visualType: "water",
        description: "Ancient Chola kingdom and Cauvery river"
    });

    threeRenderer.render(threeScene, threeCamera);

    return true;
}

// ==========================================
// RESIZE 3D RENDERER
// ==========================================

function resize3DRenderer() {
    if (!threeRenderer || !threeCamera) return;

    const size = getVideoDimensions();

    threeCamera.aspect = size.width / size.height;
    threeCamera.updateProjectionMatrix();

    threeRenderer.setSize(size.width, size.height, false);

    if (threeRenderer.domElement) {
        threeRenderer.domElement.style.width = "100%";
        threeRenderer.domElement.style.height = "100%";
    }

    threeRenderer.render(threeScene, threeCamera);
}

// ==========================================
// RENDER ONE 3D FRAME
// ==========================================

function render3DFrame(sceneData, progress = 0, elapsed = 0) {
    if (!threeRenderer || !threeScene || !threeCamera) return;

    const currentScene = sceneData || {
        visualType: "water",
        description: "Ancient Chola kingdom"
    };

    if (active3DScene !== currentScene) {
        active3DScene = currentScene;
        build3DWorld(currentScene);
    }

    active3DProgress = progress;

    const base = threeWorld.userData.baseCamera;

    // Smooth cinematic camera movement
    const movement = progress * 1.8;

    threeCamera.position.x = base.x + Math.sin(elapsed * 0.25) * 0.8;
    threeCamera.position.y = base.y + Math.sin(elapsed * 0.35) * 0.35;
    threeCamera.position.z = base.z - movement;

    const target = threeWorld.userData.baseTarget;

    threeCamera.lookAt(
        target.x,
        target.y + Math.sin(elapsed * 0.4) * 0.2,
        target.z - movement * 0.3
    );

    // Slowly move clouds
    threeWorld.children.forEach(object => {
        if (object.children && object.children.length > 3) {
            if (object.userData.cloud) {
                object.position.x += 0.002;
            }
        }
    });

    threeRenderer.render(threeScene, threeCamera);
}

// ==========================================
// DRAW SCENE
// ==========================================

function drawScene(scene, progress = 0, elapsed = 0) {
    if (!scene) {
        draw2DBackground();
        return;
    }

    if (is3DMode()) {
        if (!init3D()) return;

        canvas.style.display = "none";
        threeContainer.style.display = "block";

        if (active3DScene !== scene) {
            active3DScene = scene;
            build3DWorld(scene);
        }

        render3DFrame(scene, progress, elapsed);
    } else {
        threeContainer.style.display = "none";
        canvas.style.display = "block";

        draw2DScene(scene, progress);
    }
}

// ==========================================
// STOP ANIMATION
// ==========================================

function stopAnimation() {
    isPlaying = false;

    if (animationFrame !== null) {
        cancelAnimationFrame(animationFrame);
        animationFrame = null;
    }
}

// ==========================================
// PLAY PREVIEW
// ==========================================

function playAnimation() {
    if (!scenes.length) {
        updateStatus("Create scenes from your text first.");
        return;
    }

    if (currentMode === "export") {
        updateStatus("Stop the current recording first.");
        return;
    }

    stopAnimation();

    currentMode = "preview";

    if (is3DMode()) {
        if (!init3D()) {
            currentMode = "idle";
            return;
        }

        canvas.style.display = "none";
        threeContainer.style.display = "block";
        resize3DRenderer();
    } else {
        const size = ratioInput.value;

        if (size === "16:9") {
            canvas.width = 640;
            canvas.height = 360;
        } else if (size === "1:1") {
            canvas.width = 360;
            canvas.height = 360;
        } else {
            canvas.width = 360;
            canvas.height = 640;
        }

        canvas.style.display = "block";
        threeContainer.style.display = "none";
    }

    const totalDuration = Number(durationInput.value) * 1000;
    const sceneDuration = totalDuration / scenes.length;

    startTime = performance.now();
    isPlaying = true;

    let lastFrameTime = 0;

    function animate(now) {
        if (!isPlaying || currentMode !== "preview") return;

        if (now - lastFrameTime < 1000 / 24) {
            animationFrame = requestAnimationFrame(animate);
            return;
        }

        lastFrameTime = now;

        const elapsed = now - startTime;

        if (elapsed >= totalDuration) {
            stopAnimation();

            currentMode = "idle";

            drawScene(scenes[scenes.length - 1], 1, totalDuration / 1000);

            updateStatus("Preview completed.");
            return;
        }

        const sceneIndex = Math.min(
            Math.floor(elapsed / sceneDuration),
            scenes.length - 1
        );

        const progress = (elapsed % sceneDuration) / sceneDuration;

        drawScene(
            scenes[sceneIndex],
            progress,
            elapsed / 1000
        );

        animationFrame = requestAnimationFrame(animate);
    }

    animationFrame = requestAnimationFrame(animate);

    updateStatus(
        is3DMode()
            ? "Playing Realistic Cinematic 3D preview..."
            : "Playing preview..."
    );
}

// ==========================================
// STOP BUTTON
// ==========================================

function stopPreview() {
    const wasExporting = currentMode === "export";

    stopAnimation();

    if (wasExporting && recorder && recorder.state !== "inactive") {
        updateStatus("Stopping video recording...");
        recorder.stop();
        return;
    }

    currentMode = "idle";

    if (scenes.length) {
        drawScene(scenes[0], 0);
    } else {
        draw2DBackground();
    }

    updateStatus("Animation stopped.");
}

// ==========================================
// VIDEO EXPORT
// ==========================================

async function exportVideo() {
    if (!scenes.length) {
        updateStatus("Create scenes before exporting.");
        return;
    }

    if (currentMode === "export") {
        updateStatus("Video recording is already running.");
        return;
    }

    stopAnimation();

    currentMode = "export";
    recordedChunks = [];

    const use3D = is3DMode();

    let captureCanvas;

    if (use3D) {
        if (!init3D()) {
            currentMode = "idle";
            return;
        }

        threeContainer.style.display = "block";
        canvas.style.display = "none";

        resize3DRenderer();

        captureCanvas = threeRenderer.domElement;
    } else {
        threeContainer.style.display = "none";
        canvas.style.display = "block";

        setCanvasSize();

        captureCanvas = canvas;
    }

    if (!captureCanvas.captureStream || !window.MediaRecorder) {
        currentMode = "idle";
        updateStatus("Video recording is not supported in this browser.");
        return;
    }

    const supportedTypes = [
        "video/mp4;codecs=avc1",
        "video/mp4",
        "video/webm;codecs=vp9",
        "video/webm;codecs=vp8",
        "video/webm"
    ];

    recordingMimeType = supportedTypes.find(type =>
        MediaRecorder.isTypeSupported(type)
    );

    if (!recordingMimeType) {
        currentMode = "idle";
        updateStatus("This browser does not support video export.");
        return;
    }

    recordingExtension = recordingMimeType.includes("mp4") ? "mp4" : "webm";

    recordingStream = captureCanvas.captureStream(24);

    try {
        recorder = new MediaRecorder(recordingStream, {
            mimeType: recordingMimeType,
            videoBitsPerSecond: 8000000
        });
    } catch (error) {
        console.error(error);

        recordingStream.getTracks().forEach(track => track.stop());
        recordingStream = null;

        currentMode = "idle";

        updateStatus("Unable to start video recording.");
        return;
    }

    recorder.ondataavailable = event => {
        if (event.data && event.data.size > 0) {
            recordedChunks.push(event.data);
        }
    };

    recorder.onerror = event => {
        console.error("Recording error:", event);

        stopAnimation();
        currentMode = "idle";

        if (recordingStream) {
            recordingStream.getTracks().forEach(track => track.stop());
            recordingStream = null;
        }

        exportBtn.disabled = false;
        exportBtn.textContent = "Generate Video";

        updateStatus("Video recording failed.");
    };

    recorder.onstop = () => {
        const blob = new Blob(recordedChunks, {
            type: recordingMimeType
        });

        if (blob.size > 0) {
            const url = URL.createObjectURL(blob);

            const link = document.createElement("a");

            link.href = url;
            link.download = `animation-studio-video.${recordingExtension}`;
            link.style.display = "none";

            document.body.appendChild(link);
            link.click();
            link.remove();

            setTimeout(() => URL.revokeObjectURL(url), 15000);

            updateStatus(
                `Video ready. Format: ${recordingExtension.toUpperCase()}. Check Downloads.`
            );
        } else {
            updateStatus("No video data was recorded.");
        }

        if (recordingStream) {
            recordingStream.getTracks().forEach(track => track.stop());
            recordingStream = null;
        }

        recorder = null;
        currentMode = "idle";
        isPlaying = false;
        animationFrame = null;

        exportBtn.disabled = false;
        exportBtn.textContent = "Generate Video";
    };

    const totalDuration = Number(durationInput.value) * 1000;
    const sceneDuration = totalDuration / scenes.length;

    exportBtn.disabled = true;
    exportBtn.textContent = "Generating...";

    try {
        recorder.start(1000);
    } catch (error) {
        console.error(error);

        recordingStream.getTracks().forEach(track => track.stop());
        recordingStream = null;

        recorder = null;
        currentMode = "idle";

        exportBtn.disabled = false;
        exportBtn.textContent = "Generate Video";

        updateStatus("Recording could not start.");
        return;
    }

    startTime = performance.now();
    isPlaying = true;

    function recordAnimation(now) {
        if (!isPlaying || currentMode !== "export") return;

        const elapsed = now - startTime;

        if (elapsed >= totalDuration) {
            stopAnimation();

            drawScene(
                scenes[scenes.length - 1],
                1,
                totalDuration / 1000
            );

            if (recorder && recorder.state !== "inactive") {
                recorder.stop();
            }

            return;
        }

        const sceneIndex = Math.min(
            Math.floor(elapsed / sceneDuration),
            scenes.length - 1
        );

        const progress = (elapsed % sceneDuration) / sceneDuration;

        drawScene(
            scenes[sceneIndex],
            progress,
            elapsed / 1000
        );

        animationFrame = requestAnimationFrame(recordAnimation);
    }

    animationFrame = requestAnimationFrame(recordAnimation);

    updateStatus(
        use3D
            ? "Generating Realistic Cinematic 3D video..."
            : "Generating video..."
    );
}

// ==========================================
// STYLE SWITCH
// ==========================================

styleInput.addEventListener("change", () => {
    stopAnimation();

    currentMode = "idle";

    if (is3DMode()) {
        if (!init3D()) return;

        canvas.style.display = "none";
        threeContainer.style.display = "block";

        if (scenes.length) {
            active3DScene = null;
            drawScene(scenes[0], 0);
        } else {
            build3DWorld({
                visualType: "water",
                description: "Ancient Chola kingdom and Cauvery river"
            });

            threeRenderer.render(threeScene, threeCamera);
        }

        updateStatus("Realistic Cinematic 3D mode selected.");
    } else {
        threeContainer.style.display = "none";
        canvas.style.display = "block";

        if (scenes.length) {
            drawScene(scenes[0], 0);
        } else {
            draw2DBackground();
        }

        updateStatus("2D animation mode selected.");
    }
});

// ==========================================
// BUTTON EVENTS
// ==========================================

generateScenesBtn.addEventListener("click", createScenesFromText);

addSceneBtn.addEventListener("click", addScene);

previewBtn.addEventListener("click", playAnimation);

stopBtn.addEventListener("click", stopPreview);

exportBtn.addEventListener("click", exportVideo);

ratioInput.addEventListener("change", () => {
    if (currentMode !== "idle") return;

    setCanvasSize();

    if (is3DMode()) {
        resize3DRenderer();
    }
});

// ==========================================
// INITIALIZE
// ==========================================

setCanvasSize();

if (is3DMode()) {
    init3D();

    canvas.style.display = "none";
    threeContainer.style.display = "block";

    updateStatus("Realistic Cinematic 3D engine initialized.");
} else {
    canvas.style.display = "block";
    threeContainer.style.display = "none";

    draw2DBackground();
}

console.log("ANIMATION STUDIO: 3D and 2D systems loaded.");
