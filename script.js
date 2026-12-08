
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

// STATUS
function updateStatus(message) {
    statusMessage.textContent = message;
}

// CANVAS SIZE
function setCanvasSize() {
    const ratio = ratioInput.value;

    if (ratio === "16:9") {
        canvas.width = 1920;
        canvas.height = 1080;
    } else if (ratio === "1:1") {
        canvas.width = 1080;
        canvas.height = 1080;
    } else {
        canvas.width = 1080;
        canvas.height = 1920;
    }

    if (scenes.length) {
        drawScene(scenes[0], 0);
    } else {
        drawBackground(0);
    }
}

// PROMPT SPLITTER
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

// VISUAL DETECTION
function detectVisualType(description) {
    const text = description.toLowerCase();

    if (/temple|mandir|gopuram|shrine|worship|god|goddess/.test(text)) return "temple";
    if (/village|farm|farmer|hut|rural|countryside/.test(text)) return "village";
    if (/forest|jungle|tree|wildlife|woodland/.test(text)) return "forest";
    if (/mountain|hill|valley|peak|waterfall/.test(text)) return "mountain";
    if (/city|town|street|building|traffic|urban/.test(text)) return "city";
    if (/river|lake|ocean|sea|beach|boat/.test(text)) return "water";

    return "nature";
}

// CREATE SCENES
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

    if (scenes.length) {
        drawScene(scenes[0], 0);
    }

    updateStatus(scenes.length + " scenes created successfully.");
}

// ADD SCENE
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

// RENDER SCENE LIST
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
                drawBackground(0);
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

// BACKGROUND
function drawBackground(progress = 0) {
    const width = canvas.width;
    const height = canvas.height;

    const style = styleInput.value;

    let topColor = "#18243b";
    let bottomColor = "#b76b43";

    if (style === "storybook") {
        topColor = "#384d45";
        bottomColor = "#d69b59";
    }

    if (style === "watercolor") {
        topColor = "#597b91";
        bottomColor = "#d6b88a";
    }

    const gradient = ctx.createLinearGradient(0, 0, 0, height);

    gradient.addColorStop(0, topColor);
    gradient.addColorStop(1, bottomColor);

    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);

    const sunX = width * 0.78;
    const sunY = height * 0.23;
    const sunSize = Math.min(width, height) * 0.08;

    ctx.fillStyle = "rgba(255, 221, 145, 0.9)";
    ctx.beginPath();
    ctx.arc(sunX, sunY, sunSize, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "rgba(35, 45, 47, 0.45)";

    ctx.beginPath();
    ctx.moveTo(0, height * 0.63);
    ctx.quadraticCurveTo(width * 0.25, height * 0.48, width * 0.5, height * 0.63);
    ctx.quadraticCurveTo(width * 0.75, height * 0.78, width, height * 0.59);
    ctx.lineTo(width, height);
    ctx.lineTo(0, height);
    ctx.fill();
}

// TEMPLE
function drawTemple() {
    const width = canvas.width;
    const height = canvas.height;

    const scale = Math.min(width, height) / 1080;

    ctx.save();
    ctx.translate(width / 2, height * 0.72);
    ctx.scale(scale, scale);

    ctx.fillStyle = "#5b3024";
    ctx.fillRect(-250, -230, 500, 230);

    ctx.fillStyle = "#d6a45c";
    ctx.fillRect(-275, -250, 550, 22);

    ctx.fillStyle = "#874c31";

    for (let i = 0; i < 7; i++) {
        const levelWidth = 440 - i * 55;
        const y = -250 - i * 55;

        ctx.beginPath();
        ctx.moveTo(-levelWidth / 2, y);
        ctx.lineTo(levelWidth / 2, y);
        ctx.lineTo(levelWidth / 2 - 25, y - 45);
        ctx.lineTo(-levelWidth / 2 + 25, y - 45);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = "#e2b875";
        ctx.lineWidth = 5;
        ctx.stroke();
    }

    ctx.fillStyle = "#d5aa68";
    ctx.beginPath();
    ctx.arc(0, -665, 30, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#2b1d1b";

    for (let i = -2; i <= 2; i++) {
        ctx.fillRect(i * 90 - 25, -150, 50, 150);
    }

    ctx.fillStyle = "#211719";
    ctx.fillRect(-55, -115, 110, 115);

    ctx.restore();
}

// VILLAGE
function drawVillage() {
    const w = canvas.width;
    const h = canvas.height;
    const ground = h * 0.75;

    ctx.fillStyle = "#6d9b49";
    ctx.fillRect(0, ground, w, h - ground);

    for (let i = 0; i < 3; i++) {
        const x = w * (0.12 + i * 0.31);
        const y = ground - h * 0.22;

        ctx.fillStyle = "#e9c58c";
        ctx.fillRect(x, y, w * 0.19, h * 0.22);

        ctx.fillStyle = "#9b4932";
        ctx.beginPath();
        ctx.moveTo(x - 15, y);
        ctx.lineTo(x + w * 0.095, y - h * 0.12);
        ctx.lineTo(x + w * 0.19 + 15, y);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = "#49302a";
        ctx.fillRect(x + w * 0.07, y + h * 0.09, w * 0.05, h * 0.13);
    }
}

// FOREST
function drawForest() {
    const w = canvas.width;
    const h = canvas.height;

    ctx.fillStyle = "#315d38";
    ctx.fillRect(0, h * 0.68, w, h * 0.32);

    for (let i = 0; i < 7; i++) {
        const x = w * (i / 6);
        const treeHeight = h * (0.35 + (i % 3) * 0.07);

        ctx.fillStyle = "#67442d";
        ctx.fillRect(
            x - w * 0.025,
            h * 0.68 - treeHeight * 0.35,
            w * 0.05,
            treeHeight * 0.65
        );

        ctx.fillStyle = i % 2 === 0 ? "#245b36" : "#397a42";

        ctx.beginPath();
        ctx.arc(x, h * 0.68 - treeHeight * 0.55, treeHeight * 0.38, 0, Math.PI * 2);
        ctx.fill();

        ctx.beginPath();
        ctx.arc(
            x - treeHeight * 0.18,
            h * 0.68 - treeHeight * 0.4,
            treeHeight * 0.25,
            0,
            Math.PI * 2
        );
        ctx.fill();
    }
}

// MOUNTAIN
function drawMountain() {
    const w = canvas.width;
    const h = canvas.height;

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

    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.moveTo(w * 0.7, h * 0.12);
    ctx.lineTo(w * 0.61, h * 0.32);
    ctx.lineTo(w * 0.72, h * 0.27);
    ctx.lineTo(w * 0.8, h * 0.34);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "#47764b";
    ctx.fillRect(0, h * 0.75, w, h * 0.25);
}

// CITY
function drawCity() {
    const w = canvas.width;
    const h = canvas.height;
    const ground = h * 0.78;

    ctx.fillStyle = "#414c63";
    ctx.fillRect(0, ground, w, h - ground);

    for (let i = 0; i < 6; i++) {
        const x = w * (i * 0.17);
        const buildingHeight = h * (0.25 + (i % 3) * 0.12);

        ctx.fillStyle = i % 2 === 0 ? "#607c99" : "#8a9eaf";
        ctx.fillRect(x, ground - buildingHeight, w * 0.14, buildingHeight);

        ctx.fillStyle = "#f9d77b";

        for (let j = 0; j < 3; j++) {
            ctx.fillRect(
                x + w * 0.025 + j * w * 0.04,
                ground - buildingHeight + h * 0.06,
                w * 0.018,
                h * 0.035
            );
        }
    }
}

// WATER
function drawWater() {
    const w = canvas.width;
    const h = canvas.height;

    ctx.fillStyle = "#267caa";
    ctx.fillRect(0, h * 0.48, w, h * 0.52);

    ctx.fillStyle = "#8bd5e8";

    for (let i = 0; i < 5; i++) {
        const y = h * (0.57 + i * 0.08);
        ctx.fillRect(w * 0.1, y, w * 0.28, h * 0.009);
        ctx.fillRect(w * 0.58, y, w * 0.25, h * 0.009);
    }

    ctx.fillStyle = "#ffe17a";
    ctx.beginPath();
    ctx.arc(w * 0.75, h * 0.2, h * 0.055, 0, Math.PI * 2);
    ctx.fill();
}

// NATURE
function drawNature() {
    const w = canvas.width;
    const h = canvas.height;

    ctx.fillStyle = "#6caa70";
    ctx.fillRect(0, h * 0.68, w, h * 0.32);

    for (let i = 0; i < 5; i++) {
        const x = w * (0.1 + i * 0.2);

        ctx.fillStyle = "#397b47";
        ctx.beginPath();
        ctx.arc(x, h * 0.65, h * 0.09, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = "#704b32";
        ctx.fillRect(x - w * 0.015, h * 0.65, w * 0.03, h * 0.13);
    }
}

// CHARACTER
function drawCharacter(progress = 0, outfitColor = "#2878ff") {
    const w = canvas.width;
    const h = canvas.height;

    const scale = Math.min(w, h) / 420;

    const action = window.currentCharacterAction || "standing";

    let characterX = 0.72;

    if (action === "praying") characterX = 0.65;
    if (action === "waving") characterX = 0.75;

    const x = w * characterX;
    const y = h * 0.74;

    const walk = action === "running"
        ? Math.sin(progress * Math.PI * 8) * 0.55
        : action === "walking"
        ? Math.sin(progress * Math.PI * 4) * 0.25
        : 0;

    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);

    // Shadow
    ctx.fillStyle = "rgba(0,0,0,0.25)";
    ctx.beginPath();
    ctx.ellipse(0, 5, 48, 10, 0, 0, Math.PI * 2);
    ctx.fill();

    // Back hair
    ctx.fillStyle = "#29201c";
    ctx.beginPath();
    ctx.arc(0, -184, 31, 0, Math.PI * 2);
    ctx.fill();

    // Legs
    ctx.lineCap = "round";
    ctx.strokeStyle = "#26344a";
    ctx.lineWidth = 17;

    const legMovement = action === "running" ? walk * 1.5 : walk;

    ctx.save();
    ctx.translate(-13, -65);
    ctx.rotate(legMovement);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-7, 53);
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.translate(13, -65);
    ctx.rotate(-legMovement);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(7, 53);
    ctx.stroke();
    ctx.restore();

    // Shoes
    ctx.fillStyle = "#202735";
    ctx.beginPath();
    ctx.ellipse(-23, -7, 19, 10, -0.15, 0, Math.PI * 2);
    ctx.ellipse(23, -7, 19, 10, 0.15, 0, Math.PI * 2);
    ctx.fill();

    // Neck
    ctx.fillStyle = "#c98761";
    ctx.fillRect(-9, -151, 18, 27);

    // Body
    ctx.fillStyle = outfitColor;
    ctx.beginPath();
    ctx.moveTo(-20, -132);
    ctx.lineTo(-36, -119);
    ctx.lineTo(-31, -68);
    ctx.quadraticCurveTo(0, -55, 31, -68);
    ctx.lineTo(36, -119);
    ctx.lineTo(20, -132);
    ctx.closePath();
    ctx.fill();

    // Collar
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.moveTo(-12, -132);
    ctx.lineTo(0, -116);
    ctx.lineTo(12, -132);
    ctx.lineTo(5, -137);
    ctx.lineTo(-5, -137);
    ctx.closePath();
    ctx.fill();

    // Arms
    ctx.strokeStyle = "#c98761";
    ctx.lineWidth = 13;
    ctx.lineCap = "round";

    if (action === "praying") {
        ctx.beginPath();
        ctx.moveTo(-25, -117);
        ctx.lineTo(-8, -145);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(25, -117);
        ctx.lineTo(8, -145);
        ctx.stroke();

        ctx.fillStyle = "#c98761";
        ctx.beginPath();
        ctx.arc(0, -148, 9, 0, Math.PI * 2);
        ctx.fill();

    } else if (action === "waving") {
        ctx.beginPath();
        ctx.moveTo(-31, -117);
        ctx.lineTo(-43, -78);
        ctx.stroke();

        ctx.save();
        ctx.translate(31, -117);
        ctx.rotate(-1.8 + Math.sin(progress * Math.PI * 4) * 0.15);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(0, -43);
        ctx.stroke();
        ctx.restore();

        ctx.fillStyle = "#c98761";
        ctx.beginPath();
        ctx.arc(25, -157, 9, 0, Math.PI * 2);
        ctx.fill();

    } else {
        ctx.save();
        ctx.translate(-31, -117);
        ctx.rotate(-walk);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(-12, 38);
        ctx.stroke();
        ctx.restore();

        ctx.save();
        ctx.translate(31, -117);
        ctx.rotate(walk);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(12, 38);
        ctx.stroke();
        ctx.restore();
    }

    // Face
    ctx.fillStyle = "#d99a72";
    ctx.beginPath();
    ctx.ellipse(0, -177, 27, 34, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.beginPath();
    ctx.arc(-27, -177, 7, 0, Math.PI * 2);
    ctx.arc(27, -177, 7, 0, Math.PI * 2);
    ctx.fill();

    // Hair
    ctx.fillStyle = "#29201c";
    ctx.beginPath();
    ctx.moveTo(-27, -180);
    ctx.quadraticCurveTo(-35, -220, 0, -216);
    ctx.quadraticCurveTo(35, -220, 27, -180);
    ctx.quadraticCurveTo(12, -198, 2, -190);
    ctx.quadraticCurveTo(-12, -201, -27, -180);
    ctx.fill();

    // Eyes
    
    ctx.fillStyle = "#211b18";
    ctx.beginPath();
    ctx.arc(-10, -179, 3, 0, Math.PI * 2);
    ctx.arc(10, -179, 3, 0, Math.PI * 2);
    ctx.fill();

    // Nose
    ctx.strokeStyle = "#a96e50";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -175);
    ctx.lineTo(-2, -166);
    ctx.stroke();

    // Expression
    const expression = window.currentCharacterExpression || "happy";

    ctx.strokeStyle = "#713e32";
    ctx.fillStyle = "#713e32";
    ctx.lineWidth = 2.5;

    if (expression === "sad") {
        ctx.beginPath();
        ctx.arc(0, -151, 8, Math.PI + 0.2, Math.PI * 2 - 0.2);
        ctx.stroke();
    } else if (expression === "surprised") {
        ctx.beginPath();
        ctx.arc(0, -155, 5, 0, Math.PI * 2);
        ctx.fill();
    } else if (expression === "neutral") {
        ctx.beginPath();
        ctx.moveTo(-6, -154);
        ctx.lineTo(6, -154);
        ctx.stroke();
    } else {
        ctx.beginPath();
        ctx.arc(0, -163, 8, 0.15, Math.PI - 0.15);
        ctx.stroke();
    }

    ctx.restore();
}

// TEXT
function drawText(scene) {
    const width = canvas.width;
    const height = canvas.height;

    const title = scene.title || "ANIMATION STUDIO";
    const description = scene.description || "A story comes to life";

    const fontScale = Math.min(width, height) / 1080;

    const panelY = height * 0.79;
    const panelHeight = height * 0.18;

    ctx.fillStyle = "rgba(12, 15, 24, 0.82)";
    ctx.fillRect(0, panelY, width, panelHeight);

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    ctx.fillStyle = "#f6d58c";
    ctx.font = `bold ${Math.max(16, 42 * fontScale)}px Georgia`;

    ctx.fillText(title, width / 2, panelY + panelHeight * 0.28, width * 0.88);

    ctx.fillStyle = "#ffffff";
    ctx.font = `${Math.max(12, 25 * fontScale)}px Arial`;

    const words = description.split(/\s+/);
    const maxWidth = width * 0.85;
    const lines = [];
    let line = "";

    for (const word of words) {
        const testLine = line ? `${line} ${word}` : word;

        if (ctx.measureText(testLine).width > maxWidth && line) {
            lines.push(line);
            line = word;
        } else {
            line = testLine;
        }
    }

    if (line) lines.push(line);

    lines.slice(0, 3).forEach((text, index) => {
        ctx.fillText(
            text,
            width / 2,
            panelY + panelHeight * 0.58 + index * 36 * fontScale,
            maxWidth
        );
    });
}

// DRAW COMPLETE SCENE
function drawScene(scene, progress = 0) {
    if (!scene) {
        drawBackground(0);
        return;
    }

    const width = canvas.width;
    const height = canvas.height;

    const characterText = (scene.description || "").toLowerCase();

    ctx.save();

    drawBackground(progress);

    if (scene.image && scene.image.complete && scene.image.naturalWidth > 0) {
        const image = scene.image;

        const scale = Math.max(
            width / image.width,
            height / image.height
        );

        const zoom = 1 + progress * 0.035;

        const imageWidth = image.width * scale * zoom;
        const imageHeight = image.height * scale * zoom;

        ctx.drawImage(
            image,
            (width - imageWidth) / 2,
            (height - imageHeight) / 2,
            imageWidth,
            imageHeight
        );
    } else {
        const zoom = 1 + progress * 0.02;

        ctx.save();
        ctx.translate(width / 2, height / 2);
        ctx.scale(zoom, zoom);
        ctx.translate(-width / 2, -height / 2);

        switch (scene.visualType || detectVisualType(characterText)) {
            case "temple": drawTemple(); break;
            case "village": drawVillage(); break;
            case "forest": drawForest(); break;
            case "mountain": drawMountain(); break;
            case "city": drawCity(); break;
            case "water": drawWater(); break;
            default: drawNature();
        }

        ctx.restore();
    }

    // Facial expression
    if (/sad|cry|crying|pain|unhappy|grief/.test(characterText)) {
        window.currentCharacterExpression = "sad";
    } else if (/surprise|surprised|shock|shocked|amazed/.test(characterText)) {
        window.currentCharacterExpression = "surprised";
    } else if (/serious|angry|fight|danger/.test(characterText)) {
        window.currentCharacterExpression = "neutral";
    } else {
        window.currentCharacterExpression = "happy";
    }

    // Character action
    if (/pray|praying|worship|prayer/.test(characterText)) {
        window.currentCharacterAction = "praying";
    } else if (/wave|waving|hello|goodbye/.test(characterText)) {
        window.currentCharacterAction = "waving";
    } else if (/run|running|chase|escape/.test(characterText)) {
        window.currentCharacterAction = "running";
    } else if (/walk|walking|travel|journey/.test(characterText)) {
        window.currentCharacterAction = "walking";
    } else {
        window.currentCharacterAction = "standing";
    }

    // Outfit
    let characterColor = "#2878ff";

    if (/temple|worship|prayer|pray/.test(characterText)) {
        characterColor = "#e6a23c";
    } else if (/village|farmer|farm/.test(characterText)) {
        characterColor = "#2a9d8f";
    } else if (/run|running|chase|escape/.test(characterText)) {
        characterColor = "#e63946";
    }

    drawCharacter(progress, characterColor);
    drawText(scene);

    ctx.restore();
}

// STOP ANIMATION LOOP
function stopAnimation() {
    isPlaying = false;

    if (animationFrame !== null) {
        cancelAnimationFrame(animationFrame);
        animationFrame = null;
    }
}

// PREVIEW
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

    const ratio = ratioInput.value;

    if (ratio === "16:9") {
        canvas.width = 640;
        canvas.height = 360;
    } else if (ratio === "1:1") {
        canvas.width = 360;
        canvas.height = 360;
    } else {
        canvas.width = 360;
        canvas.height = 640;
    }

    const totalDuration = Number(durationInput.value) * 1000;
    const sceneDuration = totalDuration / scenes.length;

    startTime = performance.now();
    let lastFrameTime = 0;

    isPlaying = true;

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
            drawScene(scenes[scenes.length - 1], 1);
            updateStatus("Preview completed.");
            return;
        }

        const sceneIndex = Math.min(
            Math.floor(elapsed / sceneDuration),
            scenes.length - 1
        );

        const progress = (elapsed % sceneDuration) / sceneDuration;

        drawScene(scenes[sceneIndex], progress);

        animationFrame = requestAnimationFrame(animate);
    }

    animationFrame = requestAnimationFrame(animate);
    updateStatus("Playing preview...");
}

// STOP BUTTON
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
        drawBackground(0);
    }

    updateStatus("Animation stopped.");
}

// VIDEO EXPORT
async function exportVideo() {
    if (!scenes.length) {
        updateStatus("Create scenes before exporting.");
        return;
    }

    if (currentMode === "export") {
        updateStatus("Video recording is already running.");
        return;
    }

    if (!canvas.captureStream || !window.MediaRecorder) {
        updateStatus("Video recording is not supported in this browser.");
        return;
    }

    stopAnimation();
    currentMode = "export";
    recordedChunks = [];

    // Restore full export resolution
    setCanvasSize();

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

    recordingStream = canvas.captureStream(24);

    try {
        recorder = new MediaRecorder(recordingStream, {
            mimeType: recordingMimeType
        });
    } catch (error) {
        recordingStream.getTracks().forEach(track => track.stop());
        recordingStream = null;
        currentMode = "idle";
        updateStatus("Unable to start video recording.");
        console.error(error);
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

            drawScene(scenes[scenes.length - 1], 1);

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

        drawScene(scenes[sceneIndex], progress);

        animationFrame = requestAnimationFrame(recordAnimation);
    }

    animationFrame = requestAnimationFrame(recordAnimation);

    updateStatus("Generating video...");
}

// BUTTON EVENTS
generateScenesBtn.addEventListener("click", createScenesFromText);
addSceneBtn.addEventListener("click", addScene);
previewBtn.addEventListener("click", playAnimation);
stopBtn.addEventListener("click", stopPreview);
exportBtn.addEventListener("click", exportVideo);

ratioInput.addEventListener("change", () => {
    if (currentMode !== "idle") return;
    setCanvasSize();
});

// INITIALIZE
setCanvasSize();

// ==================================
// CLAY 3D SYSTEM - THREE.JS
// ==================================

let clayScene;
let clayCamera;
let clayRenderer;
let clayCharacter;
let clayAnimationId;

function initClay3D() {

    const container = document.getElementById("clay3DContainer");

    if (!container || !window.THREE) {
        console.error("Three.js or Clay container not found.");
        return;
    }

    if (clayRenderer) return;

    clayScene = new THREE.Scene();
    clayScene.background = new THREE.Color("#a8d8e8");

    clayCamera = new THREE.PerspectiveCamera(
        45,
        9 / 16,
        0.1,
        100
    );

    clayCamera.position.set(0, 3.2, 10);
clayCamera.lookAt(0, 1.5, -0.5);

    clayRenderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false
    });

    clayRenderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    clayRenderer.setSize(
        container.clientWidth || 360,
        container.clientHeight || 640
    );

    clayRenderer.shadowMap.enabled = true;
    clayRenderer.shadowMap.type = THREE.PCFSoftShadowMap;

    container.appendChild(clayRenderer.domElement);

    // Lighting
    const ambientLight = new THREE.AmbientLight("#ffffff", 1.8);
    clayScene.add(ambientLight);

    const sunlight = new THREE.DirectionalLight("#ffffff", 3);
    sunlight.position.set(4, 7, 5);
    sunlight.castShadow = true;
    clayScene.add(sunlight);

    // Clay material
    const clayMaterial = new THREE.MeshStandardMaterial({
        color: "#e9a77c",
        roughness: 0.92
    });

    // Character group
    clayCharacter = new THREE.Group();

    // Head
    const head = new THREE.Mesh(
        new THREE.SphereGeometry(0.48, 32, 32),
        clayMaterial
    );

    head.position.y = 2.25;
    head.castShadow = true;
    clayCharacter.add(head);

    // Body
    const body = new THREE.Mesh(
        new THREE.SphereGeometry(0.58, 32, 32),
        new THREE.MeshStandardMaterial({
            color: "#2878ff",
            roughness: 0.95
        })
    );

    body.scale.set(0.8, 1.2, 0.65);
    body.position.y = 1.25;
    body.castShadow = true;
    clayCharacter.add(body);

    // Clay 3D Arms

const armMaterial = new THREE.MeshStandardMaterial({
    color: "#e9a77c",
    roughness: 0.95
});

const leftArm = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.13, 0.65, 8, 16),
    armMaterial
);

leftArm.position.set(-0.55, 1.3, 0);
leftArm.rotation.z = -0.35;
clayCharacter.add(leftArm);

const rightArm = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.13, 0.65, 8, 16),
    armMaterial
);

rightArm.position.set(0.55, 1.3, 0);
rightArm.rotation.z = 0.35;
clayCharacter.add(rightArm);

// Clay 3D Legs

const legMaterial = new THREE.MeshStandardMaterial({
    color: "#303b65",
    roughness: 0.95
});

const leftLeg = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.16, 0.65, 8, 16),
    legMaterial
);

leftLeg.position.set(-0.23, 0.35, 0);
clayCharacter.add(leftLeg);

const rightLeg = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.16, 0.65, 8, 16),
    legMaterial
);

rightLeg.position.set(0.23, 0.35, 0);
clayCharacter.add(rightLeg);

    // Eyes
    const eyeMaterial = new THREE.MeshStandardMaterial({
        color: "#171717",
        roughness: 0.5
    });

    [-0.17, 0.17].forEach(x => {

        const eye = new THREE.Mesh(
            new THREE.SphereGeometry(0.055, 16, 16),
            eyeMaterial
        );

        eye.position.set(x, 2.3, 0.43);
        clayCharacter.add(eye);

    });

    // Ground
    const ground = new THREE.Mesh(
        new THREE.CylinderGeometry(3, 3, 0.25, 48),
        new THREE.MeshStandardMaterial({
            color: "#80b879",
            roughness: 1
        })
    );

    ground.position.y = -0.15;
    ground.receiveShadow = true;
    clayScene.add(ground);

    // Clay 3D South Indian Temple

const templeMaterial = new THREE.MeshStandardMaterial({
    color: "#e8a66e",
    roughness: 1
});

const templeBase = new THREE.Mesh(
    new THREE.BoxGeometry(2.4, 0.35, 1.5),
    templeMaterial
);

templeBase.position.set(0, 0.15, -1.2);
templeBase.castShadow = true;
clayScene.add(templeBase);

// Gopuram tiers
for (let i = 0; i < 5; i++) {

    const size = 1.8 - i * 0.28;
    const height = 0.55;

    const tier = new THREE.Mesh(
        new THREE.BoxGeometry(size, height, 0.9 - i * 0.12),
        templeMaterial
    );

    tier.position.set(
        0,
        0.55 + i * 0.48,
        -1.2
    );

    tier.castShadow = true;
    clayScene.add(tier);
}

// Temple top
const templeTop = new THREE.Mesh(
    new THREE.ConeGeometry(0.25, 0.6, 8),
    new THREE.MeshStandardMaterial({
        color: "#d6a52b",
        roughness: 0.8
    })
);

templeTop.position.set(0, 3.25, -1.2);
clayScene.add(templeTop);

    // Temple Entrance

const doorMaterial = new THREE.MeshStandardMaterial({
    color: "#75432b",
    roughness: 1
});

const templeDoor = new THREE.Mesh(
    new THREE.BoxGeometry(0.55, 0.9, 0.08),
    doorMaterial
);

templeDoor.position.set(0, 0.65, -0.70);
clayScene.add(templeDoor);

// Golden Temple Pillars

const pillarMaterial = new THREE.MeshStandardMaterial({
    color: "#e4b94f",
    roughness: 0.85
});

[-0.85, 0.85].forEach(x => {

    const pillar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.09, 0.12, 1.1, 16),
        pillarMaterial
    );

    pillar.position.set(x, 0.7, -0.65);
    pillar.castShadow = true;

    clayScene.add(pillar);

});
    clayScene.add(clayCharacter);

    // ==================================
// CLAY 3D ENVIRONMENT - TREES
// ==================================

const treeTrunkMaterial = new THREE.MeshStandardMaterial({
    color: "#87502e",
    roughness: 1
});

const leafMaterial = new THREE.MeshStandardMaterial({
    color: "#65a85a",
    roughness: 1
});

function createClayTree(x, z, size = 1) {

    const tree = new THREE.Group();

    const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(
            0.12 * size,
            0.18 * size,
            0.9 * size,
            16
        ),
        treeTrunkMaterial
    );

    trunk.position.y = 0.45 * size;
    trunk.castShadow = true;
    tree.add(trunk);

    const leaves = new THREE.Mesh(
        new THREE.SphereGeometry(0.65 * size, 24, 24),
        leafMaterial
    );

    leaves.position.y = 1.15 * size;
    leaves.scale.set(1, 1.15, 0.9);
    leaves.castShadow = true;
    tree.add(leaves);

    tree.position.set(x, 0, z);

    clayScene.add(tree);

}

createClayTree(-2.1, -1.5, 1.1);
createClayTree(2.1, -1.5, 1.1);
createClayTree(-2.3, 1.2, 0.8);
createClayTree(2.3, 1.2, 0.8);

    animateClay3D();

}

function animateClay3D() {

    clayAnimationId = requestAnimationFrame(animateClay3D);

    if (!clayRenderer || !clayCharacter) return;

    const time = performance.now() * 0.001;

   // Stable clay character animation

clayCharacter.position.y = Math.sin(time * 2) * 0.08;

clayCharacter.rotation.y = Math.sin(time) * 0.12;

clayCharacter.rotation.z = Math.sin(time * 5) * 0.04;

    clayRenderer.render(clayScene, clayCamera);

}

function stopClay3D() {

    if (clayAnimationId) {
        cancelAnimationFrame(clayAnimationId);
        clayAnimationId = null;
    }

}

// ==================================
// CLAY 3D STYLE SWITCHING
// ==================================

const clayStyleSelector = document.getElementById("videoStyle");
const clayCanvas = document.getElementById("videoCanvas");
const clayContainer = document.getElementById("clay3DContainer");

if (clayStyleSelector && clayCanvas && clayContainer) {

    clayStyleSelector.addEventListener("change", function () {

        if (this.value === "clay3d") {

            clayCanvas.style.display = "none";
            clayContainer.style.display = "block";

            initClay3D();

        } else {

            stopClay3D();

            clayContainer.style.display = "none";
            clayCanvas.style.display = "block";

        }

    });

}
