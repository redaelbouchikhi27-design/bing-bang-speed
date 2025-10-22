// --- 1. Setup Canvas and Context ---
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const startMenu = document.getElementById('startMenu');

const CANVAS_WIDTH = canvas.width;
const CANVAS_HEIGHT = canvas.height;
const BLOCK_SIZE = 40; // Base size for player and grid blocks

// --- 2. Game State and Player Data ---
let gameRunning = false;
let animationFrameId;

let score = 0;
let messageTimer = 0;
let currentMilestoneMessage = '';
let currentBiome = 'default';

// Revive System
let collectedRevives = 0; // Number of lives/orbs collected
const REVIVE_ORB_SIZE = 15;

// Score Milestones
const SCORE_MILESTONE_1 = 100; // Ability
const SCORE_MILESTONE_2 = 300; // Ability + Speed
const SCORE_MILESTONE_3 = 500; // Biome 1 (Tree/Forest)
const SCORE_MILESTONE_4 = 800; // Biome 2 (Chinese/Cherry Blossom)

// Ability/Speed State
let abilityActive = false;
const ABILITY_DURATION = 300; // Duration in frames (~5 seconds)
const INITIAL_SPEED = 6;
let currentSpeed = INITIAL_SPEED;

// Biome Colors (Background and Ground)
const BIOME_COLORS = {
    'default': { bg: '#000000', ground: '#FFFFFF', obstacle: 'red', block: '#6A5ACD', revive: 'lime' }, // Default (Earth)
    'tree': { bg: '#1E3C00', ground: '#964B00', obstacle: 'green', block: '#3C6E00', revive: 'yellow' }, // Simple Tree/Forest
    'chinese': { bg: '#AEC6CF', ground: '#FFB6C1', obstacle: 'pink', block: '#FF69B4', revive: 'white' } // Cherry Blossom/Pink
};

// Available Abilities and Messages
const ABILITIES = {
    'fly': { name: 'FLY MODE!', color: '#00FF00' },
    'drill': { name: 'DRILL TIME!', color: '#8B4513' },
    'invisible': { name: 'INVISIBLE!', color: 'gray' }
};
const MILESTONE_MESSAGES = ["DASHER!!", "SMOKEN STYLE!!", "GOOD BOY!"];
let activeAbility = null;

let player = {
    x: 50,
    y: 0,
    size: BLOCK_SIZE,
    color: BIOME_COLORS['default'].block, // Start with default block color
    velocityY: 0,
    isJumping: false,
    alive: true,
    isDrilling: false,
    isFlying: false
};

const GRAVITY = 1;
const JUMP_POWER = -20;
const DRILL_SPEED = 15;
const FLY_GRAVITY = 0.3;
const GROUND_Y = CANVAS_HEIGHT - player.size; // Y position of the ground line (400 - 40 = 360)

// --- 3. Level Data and Obstacle Generation ---
let obstacles = [];
let obstacleTimer = 0;
const SPAWN_RATE = 40; // Frames between spawning new obstacles

// Base Y positions for obstacles (bottom of the object)
// Max spike height is 3 blocks (y=240, where 360 - 3*40 = 240)
const OBSTACLE_BASE_Y_POSITIONS = [
    GROUND_Y,              
    GROUND_Y - BLOCK_SIZE,   
    GROUND_Y - 2 * BLOCK_SIZE, 
    GROUND_Y - 3 * BLOCK_SIZE  
];

function getRandomElement(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
}

function generateRandomObstacle() {
    // 10% Revive, 90% Obstacle (split between old/new)
    const randomType = Math.random();
    let type;

    if (randomType < 0.1) {
        type = 'revive'; // 10% chance for a life orb
    } else {
        const obstacleChance = Math.random();
        
        if (obstacleChance < 0.35) { // 35% chance for spike/standard block
            type = Math.random() < 0.5 ? 'spike' : 'block';
        } else { // 65% chance for new Earth obstacles
            const earthObstacles = ['pillar', 'grave', 'low_bar'];
            type = getRandomElement(earthObstacles);
        }
    }

    let obstacleData = {
        x: CANVAS_WIDTH + 20,
        y: GROUND_Y, 
        width: BLOCK_SIZE,
        height: BLOCK_SIZE,
        type: type,
        // The color is determined by the current biome
        color: BIOME_COLORS[currentBiome].obstacle 
    };
    
    // --- Define Properties based on Type ---
    if (type === 'spike') {
        // Spikes: MAX 3 blocks high
        const spikeHeights = OBSTACLE_BASE_Y_POSITIONS.slice(0, 4); 
        obstacleData.y = getRandomElement(spikeHeights);
        obstacleData.color = BIOME_COLORS[currentBiome].obstacle;
    } else if (type === 'block') {
        // Standard Jump Block: 1x1 block on ground
        obstacleData.y = GROUND_Y; 
        obstacleData.width = BLOCK_SIZE;
        obstacleData.height = BLOCK_SIZE;
        obstacleData.color = BIOME_COLORS[currentBiome].block;
    } else if (type === 'revive') {
        // Revive Orb: floats in the air
        const orbHeights = [GROUND_Y - 60, GROUND_Y - 120, GROUND_Y - 180];
        obstacleData.y = getRandomElement(orbHeights);
        obstacleData.width = REVIVE_ORB_SIZE;
        obstacleData.height = REVIVE_ORB_SIZE;
        obstacleData.color = BIOME_COLORS[currentBiome].revive;
    } 
    // --- NEW EARTH OBSTACLES (Blocks with custom dimensions) ---
    else if (type === 'pillar') {
        // Tall Pillar: 0.5 width, 3 blocks high
        obstacleData.y = GROUND_Y;
        obstacleData.width = BLOCK_SIZE / 2; 
        obstacleData.height = BLOCK_SIZE * 3; 
        obstacleData.color = BIOME_COLORS[currentBiome].block;
    } else if (type === 'grave') {
        // Grave Block: 1.5 width, 1 block high (requires jumping over)
        obstacleData.y = GROUND_Y;
        obstacleData.width = BLOCK_SIZE * 1.5; 
        obstacleData.height = BLOCK_SIZE; 
        obstacleData.color = BIOME_COLORS[currentBiome].block;
    } else if (type === 'low_bar') {
        // Low Barrier: 2 width, 0.25 block high (requires a small hop)
        obstacleData.y = GROUND_Y;
        obstacleData.width = BLOCK_SIZE * 2; 
        obstacleData.height = BLOCK_SIZE / 4; 
        obstacleData.color = BIOME_COLORS[currentBiome].block;
    }
    
    obstacles.push(obstacleData);
}

// --- 4. Game Functions ---

function resetGame() {
    // Reset player state
    player.y = GROUND_Y;
    player.velocityY = 0;
    player.isJumping = false;
    player.alive = true;
    player.isDrilling = false;
    player.isFlying = false;

    // Reset game state
    score = 0;
    obstacles = [];
    obstacleTimer = 0;
    abilityActive = false;
    messageTimer = 0;
    currentMilestoneMessage = '';
    activeAbility = null;
    currentSpeed = INITIAL_SPEED;
    currentBiome = 'default';
    player.color = BIOME_COLORS['default'].block;
    collectedRevives = 0; // Reset collected revives
}

window.startGame = function() {
    resetGame();
    startMenu.style.display = 'none';
    canvas.style.display = 'block';
    gameRunning = true;
    gameLoop();
}

// Attempts to revive the player if an orb is collected
function revivePlayer() {
    if (collectedRevives > 0) {
        collectedRevives--;
        player.alive = true;
        gameRunning = true;
        // Reset position and physics
        player.x = 50; 
        player.y = GROUND_Y;
        player.velocityY = 0;
        
        gameLoop(); 
        return true;
    }
    return false;
}

// --- 5. Collision Detection ---
function checkCollision() {
    if (!player.alive) return;
    
    const p_left = player.x;
    const p_right = player.x + player.size;
    const p_top = player.y;
    const p_bottom = player.y + player.size;

    for (let i = obstacles.length - 1; i >= 0; i--) {
        let obs = obstacles[i];
        
        const obs_left = obs.x;
        const obs_right = obs.x + obs.width; 
        
        let obs_top;
        let obs_bottom;

        // Collision box definitions
        if (obs.type === 'spike') {
            obs_top = obs.y - obs.height; 
            obs_bottom = obs.y;
        } else if (obs.type === 'revive') {
            obs_top = obs.y; 
            obs_bottom = obs.y + obs.height;
        } else {
            // All blocks (block, pillar, grave, low_bar)
            obs_top = obs.y - obs.height; 
            obs_bottom = obs.y;
        }

        // General Bounding Box Check
        if (
            p_right > obs_left &&
            p_left < obs_right &&
            p_bottom > obs_top &&
            p_top < obs_bottom
        ) {
            if (obs.type === 'revive') {
                // Collect orb and remove it
                collectedRevives++;
                obstacles.splice(i, 1); 
                continue; 
            }
            
            // Death checks start here:

            // 1. Invisible Mode Check
            if (activeAbility === 'invisible') {
                 continue;
            }
            
            // 2. Drill Mode Check: Ignore ground spikes if drilling
            if (activeAbility === 'drill' && obs.type === 'spike' && obs.y === GROUND_Y) {
                continue; 
            }
            
            // Collision detected! Player dies.
            player.alive = false;
            gameRunning = false;
            
            // Try to use a collected revive orb
            if (revivePlayer()) {
                return; 
            }

            // No revives left, show Game Over
            setTimeout(() => {
                startMenu.style.display = 'block';
                document.querySelector('#startMenu h1').textContent = `GAME OVER! Score: ${score}`;
                document.querySelector('#startMenu button').textContent = 'Restart';
            }, 1000); 
            
            cancelAnimationFrame(animationFrameId);
            return;
        }
    }
}


// --- 6. Update and Draw Functions ---

function update() {
    if (!gameRunning) return;

    // A. Player Physics (Affects fly/drill abilities)
    let currentGravity = GRAVITY;
    if (player.isFlying) {
        currentGravity = FLY_GRAVITY;
    }

    player.velocityY += currentGravity;
    
    if (player.isDrilling) {
        player.velocityY = DRILL_SPEED;
    }
    
    player.y += player.velocityY;

    // Ground check
    if (player.y >= GROUND_Y) {
        player.y = GROUND_Y;
        player.velocityY = 0;
        player.isJumping = false;
        player.isDrilling = false;
    }

    // B. Obstacle Movement, Scoring, and Cleanup
    for (let i = obstacles.length - 1; i >= 0; i--) {
        let obs = obstacles[i];
        obs.x -= currentSpeed; // Speed increases with score

        // Scoring: Only score for non-revive obstacles
        if (!obs.scored && obs.x + obs.width < player.x && obs.type !== 'revive') {
            score += 10;
            obs.scored = true;
        }

        // Cleanup: Remove off-screen obstacles
        if (obs.x + obs.width < -10) {
            obstacles.splice(i, 1);
        }
    }
    
    // C. Infinite Random Obstacle Generation
    obstacleTimer++;
    if (obstacleTimer >= SPAWN_RATE) {
        generateRandomObstacle();
        obstacleTimer = 0;
    }

    // D. Score Milestone Logic
    let milestoneReached = false;
    let nextAbility = null;
    let nextMessage = null;
    
    // Milestone 1: 100 Score - Get Ability
    if (score >= SCORE_MILESTONE_1 && score < SCORE_MILESTONE_2 && !abilityActive && score < 150) {
        milestoneReached = true;
        nextAbility = getRandomElement(['fly', 'drill', 'invisible']);
        nextMessage = getRandomElement(MILESTONE_MESSAGES);
    }
    
    // Milestone 2: 300 Score - Get Ability & Speed Increase
    if (score >= SCORE_MILESTONE_2 && score < SCORE_MILESTONE_3 && !abilityActive && score < 350) {
        milestoneReached = true;
        nextAbility = getRandomElement(['fly', 'drill', 'invisible']);
        nextMessage = "SPEED UP! (Speed: " + (currentSpeed + 2) + ")";
        currentSpeed += 2; 
    }
    
    // Milestone 3: 500 Score - Biome Change 1
    if (score >= SCORE_MILESTONE_3 && score < SCORE_MILESTONE_4 && currentBiome === 'default') {
        currentBiome = 'tree';
        nextMessage = "BIOME CHANGE: FOREST!";
        milestoneReached = true;
    }
    
    // Milestone 4: 800 Score - Biome Change 2
    if (score >= SCORE_MILESTONE_4 && currentBiome === 'tree') {
        currentBiome = 'chinese';
        nextMessage = "BIOME CHANGE: CHERRY BLOSSOM!";
        milestoneReached = true;
    }
    

    if (milestoneReached && nextMessage) {
        abilityActive = true;
        messageTimer = ABILITY_DURATION;
        activeAbility = nextAbility;
        currentMilestoneMessage = nextMessage;
    }

    // E. Ability Timer Management
    if (abilityActive) {
        messageTimer--;
        
        if (activeAbility === 'fly') player.isFlying = true;

        if (messageTimer <= 0) {
            abilityActive = false;
            activeAbility = null;
            player.isFlying = false;
            currentMilestoneMessage = ''; 
        } else {
             // Flash player color to indicate active ability
            player.color = ABILITIES[activeAbility].color;
        }
    } else {
        // Reset player color to normal biome block color
        player.color = BIOME_COLORS[currentBiome].block;
    }
    
    // F. Check for Death
    checkCollision();
}

// Function to draw a spike (triangle)
function drawSpike(obs) {
    ctx.fillStyle = obs.color;
    const x = obs.x;
    const y = obs.y; 
    const size = obs.width; 
    
    ctx.beginPath();
    ctx.moveTo(x, y); 
    ctx.lineTo(x + size / 2, y - obs.height); 
    ctx.lineTo(x + size, y); 
    ctx.closePath();
    ctx.fill();
}

// Function to draw a block (handles various square/rectangle shapes: block, pillar, grave, low_bar)
function drawBlock(obs) {
    ctx.fillStyle = obs.color;
    const x = obs.x;
    const y = obs.y; // Base Y position (ground level)
    
    // Draw the square/rectangle from its bottom-left corner up
    ctx.fillRect(x, y - obs.height, obs.width, obs.height);
    
    // Simple graphical detail for 'grave' type
    if (obs.type === 'grave') {
        ctx.fillStyle = '#111';
        ctx.fillRect(x + obs.width / 4, y - obs.height + 5, obs.width / 2, 5);
    }
}

// Function to draw a revive orb (circle)
function drawReviveOrb(obs) {
    ctx.fillStyle = obs.color;
    const x = obs.x + obs.width / 2; // Center X
    const y = obs.y + obs.height / 2; // Center Y
    const radius = obs.width / 2;
    
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
    
    // Add a simple white sparkle effect
    ctx.fillStyle = 'white';
    ctx.beginPath();
    ctx.arc(x, y, radius / 3, 0, Math.PI * 2);
    ctx.fill();
}


function draw() {
    const colors = BIOME_COLORS[currentBiome];
    
    // 1. Clear the canvas (Background changes with Biome)
    ctx.fillStyle = colors.bg;
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    // 2. Draw Obstacles (based on type)
    for (let obs of obstacles) {
        if (obs.type === 'spike') {
            drawSpike(obs);
        } else if (obs.type === 'revive') {
            drawReviveOrb(obs);
        } else {
            drawBlock(obs);
        }
    }

    // 3. Draw the Ground Line
    ctx.strokeStyle = colors.ground;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, GROUND_Y + player.size); 
    ctx.lineTo(CANVAS_WIDTH, GROUND_Y + player.size);
    ctx.stroke();

    // 4. Draw the Player (Skin) - Blink if invisible
    if (activeAbility !== 'invisible' || messageTimer % 15 < 7) { 
        ctx.fillStyle = player.color;
        
        // Draw a drill cone if drilling
        if (player.isDrilling) {
            ctx.fillStyle = 'brown';
            ctx.beginPath();
            ctx.moveTo(player.x + player.size, player.y + player.size / 2);
            ctx.lineTo(player.x + player.size + 15, player.y + player.size / 2);
            ctx.lineTo(player.x + player.size, player.y + player.size);
            ctx.fill();
        }
        
        ctx.fillRect(player.x, player.y, player.size, player.size);
    }
    
    // 5. Draw the Score, Speed, and Revives
    ctx.fillStyle = 'white';
    ctx.font = '24px Arial';
    ctx.textAlign = 'left';
    ctx.fillText(`SCORE: ${score} | SPEED: ${currentSpeed} | REVIVES: ${collectedRevives}`, 10, 30);
    
    // 6. Draw Milestone Message
    if (messageTimer > 0 && currentMilestoneMessage) {
        ctx.fillStyle = 'yellow';
        ctx.font = '36px Arial Black';
        ctx.textAlign = 'center';
        
        const displayMessage = activeAbility ? ABILITIES[activeAbility].name : currentMilestoneMessage;
        
        ctx.fillText(displayMessage, CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2);
        
        if (activeAbility && currentMilestoneMessage !== displayMessage) {
             ctx.font = '24px Arial';
             ctx.fillText(currentMilestoneMessage, CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2 + 40);
        }
    }
}

// The main loop that runs the game
function gameLoop() {
    update();
    draw();
    if (gameRunning) {
        animationFrameId = requestAnimationFrame(gameLoop);
    }
}

// --- 7. User Input (Jumping/Drilling) ---
function handleJump(event) {
    if (gameRunning && player.alive && (event.code === 'Space' || event.type === 'mousedown')) {
        
        // Drill mode is activated by clicking/spacing while in the air
        if (activeAbility === 'drill' && !player.isDrilling && player.y < GROUND_Y) {
            player.isDrilling = true;
            player.isJumping = true;
        }
        // Normal Jump
        else if (!player.isJumping) {
            player.isJumping = true;
            player.velocityY = JUMP_POWER;
        }
    }
}

document.addEventListener('keydown', handleJump);
document.addEventListener('mousedown', handleJump);
