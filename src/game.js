import { GestureRecognizer, FilesetResolver } from '@mediapipe/tasks-vision';

let audioCtx;

function playDrum() {
    const osc = audioCtx.createOscillator();
    const gainNode = audioCtx.createGain();
    osc.connect(gainNode);
    gainNode.connect(audioCtx.destination);
    
    const now = audioCtx.currentTime;
    osc.frequency.setValueAtTime(150, now);
    osc.frequency.exponentialRampToValueAtTime(0.01, now + 0.5);
    
    gainNode.gain.setValueAtTime(1, now);
    gainNode.gain.exponentialRampToValueAtTime(0.01, now + 0.5);
    
    osc.start(now);
    osc.stop(now + 0.5);
}

function playPiano() {
    const osc = audioCtx.createOscillator();
    const gainNode = audioCtx.createGain();
    osc.type = 'sine';
    osc.connect(gainNode);
    gainNode.connect(audioCtx.destination);
    
    const now = audioCtx.currentTime;
    osc.frequency.setValueAtTime(523.25, now); // C5
    
    gainNode.gain.setValueAtTime(0.5, now);
    gainNode.gain.exponentialRampToValueAtTime(0.01, now + 1.0);
    
    osc.start(now);
    osc.stop(now + 1.0);
}

function playSynth() {
    const osc = audioCtx.createOscillator();
    const gainNode = audioCtx.createGain();
    osc.type = 'square';
    osc.connect(gainNode);
    gainNode.connect(audioCtx.destination);
    
    const now = audioCtx.currentTime;
    osc.frequency.setValueAtTime(659.25, now); // E5
    
    gainNode.gain.setValueAtTime(0.3, now);
    gainNode.gain.exponentialRampToValueAtTime(0.01, now + 0.8);
    
    osc.start(now);
    osc.stop(now + 0.8);
}

function playFX() {
    const osc = audioCtx.createOscillator();
    const lfo = audioCtx.createOscillator();
    const gainNode = audioCtx.createGain();
    
    osc.type = 'sawtooth';
    lfo.type = 'sine';
    
    lfo.frequency.value = 10; // 10Hz LFO
    
    const lfoGain = audioCtx.createGain();
    lfoGain.gain.value = 200;
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);
    
    osc.connect(gainNode);
    gainNode.connect(audioCtx.destination);
    
    const now = audioCtx.currentTime;
    osc.frequency.setValueAtTime(783.99, now); // G5
    
    gainNode.gain.setValueAtTime(0.4, now);
    gainNode.gain.exponentialRampToValueAtTime(0.01, now + 0.6);
    
    lfo.start(now);
    osc.start(now);
    lfo.stop(now + 0.6);
    osc.stop(now + 0.6);
}

const soundMap = [playDrum, playPiano, playSynth, playFX];

let canvas, ctx, video;
let scoreText, comboText;
let width, height;
let laneWidth, startX;
const BEAT_LINE_OFFSET = 100;
let beatLineY;

let onGameOver;
let missesInARow = 0;
const MAX_MISSES = 10;

export function initGame(canvasEl, videoEl, scoreEl, comboEl, gameOverCallback) {
    canvas = canvasEl;
    ctx = canvas.getContext('2d');
    video = videoEl;
    scoreText = scoreEl;
    comboText = comboEl;
    onGameOver = gameOverCallback;
    
    window.addEventListener('resize', resizeCanvas);
    resizeCanvas();
}

export async function startGame() {
    if (!audioCtx) {
        audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (audioCtx.state === 'suspended') {
        await audioCtx.resume();
    }
    await setupMediaPipe();
    
    const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: 640, height: 480 }
    });
    video.srcObject = stream;
    
    // Reset state for new game
    score = 0;
    combo = 0;
    missesInARow = 0;
    speed = 3.5;
    spawnInterval = 75;
    notes = [];
    particles = [];
    texts = [];
    
    video.onloadeddata = () => {
        isRunning = true;
        loop();
    };
}

export function toggleCamera() {
    showWebcam = !showWebcam;
    return showWebcam;
}

function resizeCanvas() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
    
    // Calculate lane sizes
    laneWidth = Math.min(150, width / 5);
    startX = (width - (laneWidth * 4)) / 2;
    beatLineY = height - BEAT_LINE_OFFSET;
}

const LANE_COLORS = [
    'rgba(255, 42, 109, 1)',  // Pink
    'rgba(5, 213, 158, 1)',   // Green
    'rgba(1, 197, 255, 1)',   // Blue
    'rgba(244, 211, 94, 1)'   // Yellow
];

class Particle {
    constructor(x, y, color) {
        this.x = x;
        this.y = y;
        this.color = color;
        const angle = Math.random() * Math.PI * 2;
        const speed = Math.random() * 5 + 2;
        this.vx = Math.cos(angle) * speed;
        this.vy = Math.sin(angle) * speed;
        this.life = 1.0;
        this.decay = Math.random() * 0.05 + 0.02;
        this.size = Math.random() * 4 + 2;
    }
    update() {
        this.x += this.vx;
        this.y += this.vy;
        this.life -= this.decay;
    }
    draw(ctx) {
        ctx.globalAlpha = Math.max(0, this.life);
        ctx.fillStyle = this.color;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1.0;
    }
}

class FloatingText {
    constructor(x, y, text, color) {
        this.x = x;
        this.y = y;
        this.text = text;
        this.color = color;
        this.life = 1.0;
        this.vy = -2;
    }
    update() {
        this.y += this.vy;
        this.life -= 0.03;
    }
    draw(ctx) {
        ctx.globalAlpha = Math.max(0, this.life);
        ctx.font = 'bold 24px Outfit';
        ctx.textAlign = 'center';
        ctx.fillStyle = this.color;
        ctx.fillText(this.text, this.x, this.y);
        ctx.globalAlpha = 1.0;
    }
}

class Note {
    constructor(lane) {
        this.lane = lane;
        this.y = -50;
        this.active = true;
        this.tailLength = 60;
    }
    
    update(speed) {
        this.y += speed;
    }
    
    draw(ctx) {
        const x = startX + this.lane * laneWidth + 10;
        const w = laneWidth - 20;
        const h = 25;
        
        const color = LANE_COLORS[this.lane];
        
        // Draw comet tail
        const gradient = ctx.createLinearGradient(0, this.y, 0, this.y - this.tailLength);
        gradient.addColorStop(0, color.replace('1)', '0.8)'));
        gradient.addColorStop(1, color.replace('1)', '0)'));
        
        ctx.fillStyle = gradient;
        ctx.beginPath();
        ctx.roundRect(x + 5, this.y - this.tailLength, w - 10, this.tailLength, 5);
        ctx.fill();

        // Draw note head
        ctx.fillStyle = color;
        ctx.shadowColor = color;
        ctx.shadowBlur = 20;
        
        ctx.beginPath();
        ctx.roundRect(x, this.y, w, h, 12);
        ctx.fill();
        
        ctx.fillStyle = '#ffffff';
        ctx.shadowBlur = 0;
        ctx.beginPath();
        ctx.roundRect(x + 5, this.y + 5, w - 10, h - 10, 6);
        ctx.fill();
    }
}

let notes = [];
let particles = [];
let texts = [];
let score = 0;
let combo = 0;
let speed = 1.5; // Moderately fast initial speed
let spawnTimer = 0;
let spawnInterval = 75; // Approx every 1.25 seconds
let isRunning = false;
let laneGlows = [0, 0, 0, 0];
let activeLanes = new Set();



function spawnNote() {
    const lane = Math.floor(Math.random() * 4);
    notes.push(new Note(lane));
}

function updateGame() {
    if (!isRunning) return;
    
    spawnTimer--;
    if (spawnTimer <= 0) {
        spawnNote();
        // Very gentle difficulty ramp-up
        spawnInterval = Math.max(40, spawnInterval - 0.2);
        speed += 0.01;
        spawnTimer = spawnInterval;
    }
    
    const hitWindow = 150; // Very generous hit window (forgiving timing)
    
    for (let i = notes.length - 1; i >= 0; i--) {
        const note = notes[i];
        note.update(speed);
        
        if (Math.abs(note.y - beatLineY) < hitWindow) {
            if (activeLanes.has(note.lane)) {
                // Hit!
                const pts = 10 + combo;
                score += pts;
                combo += 1;
                laneGlows[note.lane] = 1.0;
                soundMap[note.lane]();
                
                const tx = startX + note.lane * laneWidth + laneWidth / 2;
                
                // Spawn particles
                for(let p = 0; p < 15; p++) {
                    particles.push(new Particle(tx, beatLineY, LANE_COLORS[note.lane]));
                }
                
                // Spawn floating text
                texts.push(new FloatingText(tx, beatLineY - 20, `+${pts}`, LANE_COLORS[note.lane]));
                
                notes.splice(i, 1);
                activeLanes.delete(note.lane); // Consume gesture
                missesInARow = 0; // Reset misses on hit
                
                scoreText.textContent = `SCORE: ${score}`;
                comboText.textContent = `COMBO: ${combo}`;
            }
        } else if (note.y > height) {
            // Miss!
            combo = 0;
            missesInARow++;
            notes.splice(i, 1);
            comboText.textContent = `COMBO: ${combo}`;

            if (missesInARow >= MAX_MISSES) {
                isRunning = false;
                if (onGameOver) onGameOver(score);
            }
        }
    }
    
    // Update particles
    for(let i = particles.length - 1; i >= 0; i--) {
        particles[i].update();
        if(particles[i].life <= 0) particles.splice(i, 1);
    }
    
    // Update texts
    for(let i = texts.length - 1; i >= 0; i--) {
        texts[i].update();
        if(texts[i].life <= 0) texts.splice(i, 1);
    }
    
    // Decay lane glows
    for (let i = 0; i < 4; i++) {
        if (laneGlows[i] > 0) {
            laneGlows[i] -= 0.05;
            if (laneGlows[i] < 0) laneGlows[i] = 0;
        }
    }
}

// Draw skeletons directly
function drawLandmarks(landmarksArray) {
    const connections = [
        [0, 1], [1, 2], [2, 3], [3, 4],        // Thumb
        [0, 5], [5, 6], [6, 7], [7, 8],        // Index
        [5, 9], [9, 10], [10, 11], [11, 12],   // Middle
        [9, 13], [13, 14], [14, 15], [15, 16], // Ring
        [13, 17], [17, 18], [18, 19], [19, 20],// Pinky
        [0, 17]                                // Palm base
    ];
    
    for (const hand of landmarksArray) {
        // Draw connections
        ctx.strokeStyle = 'rgba(0, 255, 0, 0.7)';
        ctx.lineWidth = 3;
        for (const [p1, p2] of connections) {
            const pt1 = hand[p1];
            const pt2 = hand[p2];
            ctx.beginPath();
            ctx.moveTo(pt1.x * width, pt1.y * height);
            ctx.lineTo(pt2.x * width, pt2.y * height);
            ctx.stroke();
        }
        
        // Draw points
        ctx.fillStyle = 'rgba(255, 0, 0, 0.8)';
        for (const pt of hand) {
            ctx.beginPath();
            ctx.arc(pt.x * width, pt.y * height, 5, 0, 2 * Math.PI);
            ctx.fill();
        }
    }
}

function drawGame() {
    ctx.clearRect(0, 0, width, height);
    
    // Draw video background if enabled
    if (showWebcam && video.readyState === video.HAVE_ENOUGH_DATA) {
        ctx.save();
        // Mirror the video horizontally
        ctx.scale(-1, 1);
        ctx.drawImage(video, -width, 0, width, height);
        ctx.restore();
        
        // Add dark overlay
        ctx.fillStyle = 'rgba(10, 10, 22, 0.6)';
        ctx.fillRect(0, 0, width, height);
    }
    
    // Draw lanes
    for (let i = 0; i < 4; i++) {
        const x = startX + i * laneWidth;
        
        // Lane background gradient (perspective fading)
        const laneGradient = ctx.createLinearGradient(0, 0, 0, height);
        laneGradient.addColorStop(0, 'rgba(20, 20, 30, 0.0)');
        laneGradient.addColorStop(1, 'rgba(20, 20, 30, 0.5)');
        ctx.fillStyle = laneGradient;
        ctx.fillRect(x, 0, laneWidth, height);
        
        // Lane hit glow
        if (laneGlows[i] > 0) {
            const glowGrad = ctx.createLinearGradient(0, beatLineY - 300, 0, height);
            glowGrad.addColorStop(0, LANE_COLORS[i].replace('1)', '0)'));
            glowGrad.addColorStop(1, LANE_COLORS[i].replace('1)', `${laneGlows[i] * 0.8})`));
            ctx.fillStyle = glowGrad;
            ctx.fillRect(x, 0, laneWidth, height);
        }
        
        // Separator lines
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
        ctx.stroke();
    }
    
    // Rightmost separator
    ctx.beginPath();
    ctx.moveTo(startX + 4 * laneWidth, 0);
    ctx.lineTo(startX + 4 * laneWidth, height);
    ctx.stroke();
    
    // Beat Line (glowing)
    ctx.shadowColor = 'rgba(255, 255, 255, 0.8)';
    ctx.shadowBlur = 10;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(startX, beatLineY);
    ctx.lineTo(startX + 4 * laneWidth, beatLineY);
    ctx.stroke();
    ctx.shadowBlur = 0; // reset
    
    // Notes
    for (const note of notes) {
        note.draw(ctx);
    }
    
    // Target markers
    const LANE_EMOJIS = ['✊', '✋', '✌️', '👍'];
    for (let i = 0; i < 4; i++) {
        const x = startX + i * laneWidth + laneWidth / 2;
        
        ctx.beginPath();
        ctx.arc(x, beatLineY, 35, 0, 2 * Math.PI);
        if (activeLanes.has(i)) {
            ctx.shadowColor = LANE_COLORS[i];
            ctx.shadowBlur = 20;
            ctx.fillStyle = LANE_COLORS[i];
            ctx.fill();
            ctx.shadowBlur = 0;
            
            ctx.strokeStyle = 'white';
            ctx.lineWidth = 3;
            ctx.stroke();
        } else {
            ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
            ctx.fill();
            ctx.strokeStyle = LANE_COLORS[i];
            ctx.lineWidth = 2;
            ctx.stroke();
        }
        
        // Draw Emoji inside marker
        ctx.font = '28px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(LANE_EMOJIS[i], x, beatLineY + 2);
    }
    
    // Draw Particles
    for (const p of particles) p.draw(ctx);
    
    // Draw Floating Texts
    for (const t of texts) t.draw(ctx);
}

let gestureRecognizer;
let lastVideoTime = -1;
let showWebcam = true;

async function setupMediaPipe() {
    const vision = await FilesetResolver.forVisionTasks(
        "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.3/wasm"
    );
    gestureRecognizer = await GestureRecognizer.createFromOptions(vision, {
        baseOptions: {
            modelAssetPath: "./gesture_recognizer.task",
            delegate: "GPU"
        },
        runningMode: "VIDEO",
        numHands: 2
    });
}

// The mapping is the same as python
// L-Fist (0), L-Palm (1), R-Peace (2), R-Thumb (3)
function mapGestures(results) {
    activeLanes.clear();
    if (results.gestures.length > 0) {
        for (let i = 0; i < results.gestures.length; i++) {
            const gestureCat = results.gestures[i][0].categoryName;
            if (gestureCat === "None") continue;
            
            const x = results.landmarks[i][0].x;
            const side = x > 0.5 ? "Left" : "Right";
            
            if (side === "Left" && gestureCat === "Closed_Fist") activeLanes.add(0);
            if (side === "Left" && gestureCat === "Open_Palm") activeLanes.add(1);
            if (side === "Right" && gestureCat === "Victory") activeLanes.add(2);
            if (side === "Right" && gestureCat === "Thumb_Up") activeLanes.add(3);
        }
    }
}

let lastResults = null;

async function loop() {
    if (video.readyState >= 2 && isRunning) {
        if (video.currentTime !== lastVideoTime) {
            lastVideoTime = video.currentTime;
            lastResults = gestureRecognizer.recognizeForVideo(video, performance.now());
            mapGestures(lastResults);
        }
    }
    
    if (isRunning) {
        updateGame();
        drawGame();
        
        if (showWebcam && lastResults && lastResults.landmarks) {
            // Mirror the landmarks before drawing
            const mirroredLandmarks = lastResults.landmarks.map(hand => 
                hand.map(p => ({x: 1.0 - p.x, y: p.y, z: p.z}))
            );
            drawLandmarks(mirroredLandmarks);
            
            // Draw gesture text
            if (lastResults.gestures.length > 0) {
                for (let i = 0; i < lastResults.gestures.length; i++) {
                    const gestureCat = lastResults.gestures[i][0].categoryName;
                    if (gestureCat === "None") continue;
                    const x = lastResults.landmarks[i][0].x;
                    const mirroredX = 1.0 - x;
                    const px = mirroredX * width;
                    const py = lastResults.landmarks[i][0].y * height;
                    ctx.fillStyle = 'white';
                    ctx.font = '20px Outfit';
                    ctx.fillText(gestureCat, px, py - 20);
                }
            }
        }
    }
    
    requestAnimationFrame(loop);
}


