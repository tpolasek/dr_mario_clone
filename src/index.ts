// Bloxy - A retro falling-block puzzle game

// Constants
const GRID_WIDTH = 8;
const GRID_HEIGHT = 16;
const BLOCK_SIZE = 40;
const ANIMATION_SPEED = 16;

// Colors (retro palette)
const COLORS = {
  background: '#1a1a2e',
  bottleBg: '#16213e',
  bottleBorder: '#e94560',
  red: '#e94560',
  yellow: '#f39c12',
  blue: '#3498db',
  virusRed: '#c0392b',
  virusYellow: '#f1c40f',
  virusBlue: '#2980b9',
  capsuleRed: '#e74c3c',
  capsuleYellow: '#f39c12',
  capsuleBlue: '#3498db',
  text: '#ecf0f1',
  highlight: '#9b59b6'
};

type Color = 'red' | 'yellow' | 'blue' | null;
type Cell = { color: Color; isVirus: boolean };
type Capsule = {
  halves: [Color, Color];
  rotationState: number;
  x: number;
  y: number;
};

function getOrientation(rotationState: number): 'horizontal' | 'vertical' {
  return rotationState % 2 === 0 ? 'horizontal' : 'vertical';
}

function getHalvesForRotation(halves: [Color, Color], rotationState: number): [Color, Color] {
  const state = rotationState % 4;
  if (state === 0 || state === 2) {
    return state === 0 ? halves : [halves[1], halves[0]];
  }
  return halves;
}

class Bloxy {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  grid: Cell[][] = [];
  currentCapsule: Capsule | null = null;
  virusLevel: 'L' | 'M' | 'H';
  speed: number;
  score: number;
  chainCount: number;
  gameOver: boolean;
  lastTime: number;
  fallTimer: number;
  animating: boolean;
  gravityPhase: boolean;
  gravityTimer: number;

  constructor() {
    this.canvas = document.getElementById('gameCanvas') as HTMLCanvasElement;
    this.ctx = this.canvas.getContext('2d')!;
    
    this.canvas.width = GRID_WIDTH * BLOCK_SIZE + 40;
    this.canvas.height = GRID_HEIGHT * BLOCK_SIZE + 100;
    
    this.virusLevel = 'M';
    this.speed = 5;
    this.score = 0;
    this.chainCount = 0;
    this.gameOver = false;
    this.lastTime = 0;
    this.fallTimer = 0;
    this.animating = false;
    this.gravityPhase = false;
    this.gravityTimer = 0;
    
    this.initGrid();
    this.spawnViruses();
    this.spawnCapsule();
    
    this.setupControls();
    requestAnimationFrame((t) => this.gameLoop(t));
  }

  initGrid(): void {
    this.grid = [];
    for (let y = 0; y < GRID_HEIGHT; y++) {
      const row: Cell[] = [];
      for (let x = 0; x < GRID_WIDTH; x++) {
        row.push({ color: null, isVirus: false });
      }
      this.grid.push(row);
    }
  }

  spawnViruses(): void {
    const virusCounts = { L: 4, M: 8, H: 12 };
    const count = virusCounts[this.virusLevel];
    const virusColors: Color[] = ['red', 'yellow', 'blue'];
    
    let placed = 0;
    while (placed < count) {
      const x = Math.floor(Math.random() * GRID_WIDTH);
      const y = Math.floor(Math.random() * (GRID_HEIGHT - 2)) + 2;
      
      if (this.grid[y][x].color === null) {
        this.grid[y][x] = {
          color: virusColors[Math.floor(Math.random() * 3)],
          isVirus: true
        };
        placed++;
      }
    }
  }

  spawnCapsule(): void {
    const colors: Color[] = ['red', 'yellow', 'blue'];
    const h1 = colors[Math.floor(Math.random() * 3)];
    const h2 = colors[Math.floor(Math.random() * 3)];
    
    this.currentCapsule = {
      halves: [h1, h2],
      rotationState: 0,
      x: Math.floor(GRID_WIDTH / 2) - 1,
      y: -1
    };
    
    if (!this.canMove(0, 1)) {
      this.gameOver = true;
    }
  }

  setupControls(): void {
    document.addEventListener('keydown', (e) => {
      if (this.gameOver || this.animating || this.gravityPhase) return;
      
      switch (e.key) {
        case 'ArrowLeft':
          e.preventDefault();
          this.move(-1, 0);
          break;
        case 'ArrowRight':
          e.preventDefault();
          this.move(1, 0);
          break;
        case 'ArrowDown':
          e.preventDefault();
          this.move(0, 1);
          break;
        case 'ArrowUp':
          e.preventDefault();
          this.rotate();
          break;
        case ' ':
          e.preventDefault();
          this.hardDrop();
          break;
      }
    });
    
    document.getElementById('resetBtn')!.addEventListener('click', () => {
      this.resetGame();
    });
  }

  move(dx: number, dy: number): boolean {
    if (!this.currentCapsule) return false;
    
    const newX = this.currentCapsule.x + dx;
    const newY = this.currentCapsule.y + dy;
    
    if (this.canMove(dx, dy)) {
      this.currentCapsule.x = newX;
      this.currentCapsule.y = newY;
      return true;
    }
    
    if (dy > 0 && this.currentCapsule.y >= 0) {
      this.lockCapsule();
    }
    
    return false;
  }

  canMove(dx: number, dy: number): boolean {
    if (!this.currentCapsule) return false;
    
    const newX = this.currentCapsule.x + dx;
    const newY = this.currentCapsule.y + dy;
    
    const orientation = getOrientation(this.currentCapsule.rotationState);
    const blocks = this.getCapsuleBlocks(newX, newY, orientation);
    
    for (const { x, y } of blocks) {
      if (x < 0 || x >= GRID_WIDTH) return false;
      if (y >= GRID_HEIGHT) return false;
      if (y >= 0 && this.grid[y][x].color !== null) return false;
    }
    
    return true;
  }

  getCapsuleBlocks(x: number, y: number, orientation: string): { x: number; y: number }[] {
    if (orientation === 'horizontal') {
      return [{ x, y }, { x: x + 1, y }];
    }
    return [{ x, y }, { x, y: y + 1 }];
  }

  rotate(): void {
    if (!this.currentCapsule) return;
    
    const newRotationState = (this.currentCapsule.rotationState + 1) % 4;
    const newOrientation = getOrientation(newRotationState);
    
    if (this.canRotate(newOrientation)) {
      this.currentCapsule.rotationState = newRotationState;
    } else if (this.currentCapsule.x > 0 && this.canRotate(newOrientation, -1, 0)) {
      this.currentCapsule.x--;
      this.currentCapsule.rotationState = newRotationState;
    } else if (this.currentCapsule.x < GRID_WIDTH - 2 && this.canRotate(newOrientation, 1, 0)) {
      this.currentCapsule.x++;
      this.currentCapsule.rotationState = newRotationState;
    }
  }

  canRotate(orientation: string, dx = 0, dy = 0): boolean {
    if (!this.currentCapsule) return false;
    
    const newX = this.currentCapsule.x + dx;
    const newY = this.currentCapsule.y + dy;
    const blocks = this.getCapsuleBlocks(newX, newY, orientation);
    
    for (const { x, y } of blocks) {
      if (x < 0 || x >= GRID_WIDTH) return false;
      if (y >= GRID_HEIGHT) return false;
      if (y >= 0 && this.grid[y][x].color !== null) return false;
    }
    
    return true;
  }

  hardDrop(): void {
    while (this.move(0, 1)) {}
    this.lockCapsule();
  }

  lockCapsule(): void {
    if (!this.currentCapsule) return;
    
    const orientation = getOrientation(this.currentCapsule.rotationState);
    const effectiveHalves = getHalvesForRotation(this.currentCapsule.halves, this.currentCapsule.rotationState);
    
    const blocks = this.getCapsuleBlocks(
      this.currentCapsule.x,
      this.currentCapsule.y,
      orientation
    );
    
    for (let i = 0; i < blocks.length; i++) {
      const { x, y } = blocks[i];
      if (y >= 0 && y < GRID_HEIGHT && x >= 0 && x < GRID_WIDTH) {
        this.grid[y][x] = {
          color: effectiveHalves[i],
          isVirus: false
        };
      }
    }
    
    this.currentCapsule = null;
    this.processMatches();
  }

  processMatches(): void {
    let matchesFound = true;
    let clearedAnyMatches = false;
    
    while (matchesFound) {
      const matches = this.findMatches();
      
      if (matches.length > 0) {
        clearedAnyMatches = true;
        this.chainCount++;
        this.clearMatches(matches);
        matchesFound = true;
      } else {
        matchesFound = false;
      }
    }
    
    if (clearedAnyMatches) {
      this.applyGravityStep();
    } else {
      this.checkWin();
      if (!this.gameOver) {
        this.spawnCapsule();
      }
    }
  }

  findMatches(): { x: number; y: number; color: Color }[] {
    const matches = new Set<string>();
    
    for (let y = 0; y < GRID_HEIGHT; y++) {
      for (let x = 0; x < GRID_WIDTH - 3; x++) {
        for (let i = 0; i <= 3; i++) {
          const startX = x + i;
          const color = this.grid[y][startX]?.color;
          if (color && this.checkHorizontalMatch(startX, y, color)) {
            for (let j = 0; j < 4; j++) {
              matches.add(`${startX + j},${y}`);
            }
          }
        }
      }
    }
    
    for (let x = 0; x < GRID_WIDTH; x++) {
      for (let y = 0; y < GRID_HEIGHT - 3; y++) {
        for (let i = 0; i <= 3; i++) {
          const startY = y + i;
          const color = this.grid[startY][x]?.color;
          if (color && this.checkVerticalMatch(x, startY, color)) {
            for (let j = 0; j < 4; j++) {
              matches.add(`${x},${startY + j}`);
            }
          }
        }
      }
    }
    
    return Array.from(matches).map(m => {
      const [x, y] = m.split(',').map(Number);
      return { x, y, color: this.grid[y][x].color! };
    });
  }

  checkHorizontalMatch(x: number, y: number, color: Color): boolean {
    if (x + 3 >= GRID_WIDTH) return false;
    for (let i = 0; i < 4; i++) {
      if (this.grid[y][x + i]?.color !== color) return false;
    }
    return true;
  }

  checkVerticalMatch(x: number, y: number, color: Color): boolean {
    if (y + 3 >= GRID_HEIGHT) return false;
    for (let i = 0; i < 4; i++) {
      if (this.grid[y + i][x]?.color !== color) return false;
    }
    return true;
  }

  clearMatches(matches: { x: number; y: number; color: Color }[]): void {
    for (const { x, y } of matches) {
      this.grid[y][x] = { color: null, isVirus: false };
    }
  }

  applyGravityTick(): boolean {
    let moved = false;
    for (let x = 0; x < GRID_WIDTH; x++) {
      for (let y = GRID_HEIGHT - 2; y >= 0; y--) {
        if (this.grid[y][x].color !== null && !this.grid[y][x].isVirus) {
          if (this.grid[y + 1][x].color === null) {
            this.grid[y + 1][x] = this.grid[y][x];
            this.grid[y][x] = { color: null, isVirus: false };
            moved = true;
          }
        }
      }
    }
    return moved;
  }

  applyGravityStep(): void {
    this.gravityPhase = true;
    
    const didMove = this.applyGravityTick();
    
    if (didMove) {
      this.gravityTimer = 0;
    } else {
      this.gravityPhase = false;
      this.processChainReaction();
    }
  }

  processChainReaction(): void {
    const matches = this.findMatches();
    
    if (matches.length > 0) {
      this.chainCount++;
      this.clearMatches(matches);
      this.applyGravityStep();
    } else {
      this.updateScore();
      this.checkWin();
      if (!this.gameOver) {
        this.spawnCapsule();
      }
    }
  }

  updateScore(): void {
    const baseScore = 100;
    const multiplier = Math.pow(2, this.chainCount - 1);
    this.score += baseScore * multiplier;
    this.chainCount = 0;
  }

  checkWin(): void {
    let hasViruses = false;
    for (let y = 0; y < GRID_HEIGHT; y++) {
      for (let x = 0; x < GRID_WIDTH; x++) {
        if (this.grid[y][x].isVirus) {
          hasViruses = true;
          break;
        }
      }
    }
    
    if (!hasViruses) {
      this.score += 1000;
      this.initGrid();
      this.spawnViruses();
    }
  }

  resetGame(): void {
    this.score = 0;
    this.gameOver = false;
    this.chainCount = 0;
    this.initGrid();
    this.spawnViruses();
    this.spawnCapsule();
  }

  gameLoop(timestamp: number): void {
    const deltaTime = timestamp - this.lastTime;
    this.lastTime = timestamp;
    
    if (this.gravityPhase) {
      this.gravityTimer += deltaTime;
      const fallInterval = Math.max(100, 1000 - this.speed * 40);
      
      if (this.gravityTimer >= fallInterval) {
        this.applyGravityStep();
        this.gravityTimer = 0;
      }
    } else if (!this.animating && !this.gameOver && this.currentCapsule) {
      this.fallTimer += deltaTime;
      const fallInterval = Math.max(100, 1000 - this.speed * 40);
      
      if (this.fallTimer >= fallInterval) {
        this.move(0, 1);
        this.fallTimer = 0;
      }
    }
    
    this.render();
    requestAnimationFrame((t) => this.gameLoop(t));
  }

  render(): void {
    this.ctx.fillStyle = COLORS.background;
    this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    
    this.drawBottle();
    this.drawGrid();
    this.drawCapsule();
    this.drawUI();
    
    if (this.gameOver) {
      this.drawGameOver();
    }
  }

  drawBottle(): void {
    const offsetX = 20;
    const offsetY = 50;
    
    this.ctx.strokeStyle = COLORS.bottleBorder;
    this.ctx.lineWidth = 4;
    this.ctx.lineCap = 'round';
    
    this.ctx.beginPath();
    this.ctx.moveTo(offsetX, offsetY);
    this.ctx.lineTo(offsetX, offsetY + GRID_HEIGHT * BLOCK_SIZE);
    this.ctx.lineTo(offsetX + GRID_WIDTH * BLOCK_SIZE, offsetY + GRID_HEIGHT * BLOCK_SIZE);
    this.ctx.lineTo(offsetX + GRID_WIDTH * BLOCK_SIZE, offsetY);
    this.ctx.stroke();
    
    this.ctx.fillStyle = COLORS.bottleBg;
    this.ctx.fillRect(offsetX + 2, offsetY + 2, GRID_WIDTH * BLOCK_SIZE - 4, GRID_HEIGHT * BLOCK_SIZE - 4);
  }

  drawGrid(): void {
    const offsetX = 20;
    const offsetY = 50;
    
    for (let y = 0; y < GRID_HEIGHT; y++) {
      for (let x = 0; x < GRID_WIDTH; x++) {
        const cell = this.grid[y][x];
        if (cell.color !== null) {
          this.drawBlock(offsetX + x * BLOCK_SIZE, offsetY + y * BLOCK_SIZE, cell.color, cell.isVirus);
        }
      }
    }
  }

  drawBlock(x: number, y: number, color: Color, isVirus: boolean): void {
    const padding = 3;
    const size = BLOCK_SIZE - padding * 2;
    
    if (!color) return;
    
    const colorKey = color.charAt(0).toUpperCase() + color.slice(1);
    const virusKey = `virus${colorKey}` as keyof typeof COLORS;
    const capsuleKey = `capsule${colorKey}` as keyof typeof COLORS;
    this.ctx.fillStyle = isVirus ? COLORS[virusKey] : COLORS[capsuleKey] || COLORS[color];
    
    if (isVirus) {
      this.drawVirus(x + padding, y + padding, size, color);
    } else {
      this.drawCapsuleBlock(x + padding, y + padding, size, color);
    }
  }

  drawVirus(x: number, y: number, size: number, color: Color): void {
    const cx = x + size / 2;
    const cy = y + size / 2;
    const radius = size / 2 - 4;
    
    if (!color) return;
    this.ctx.strokeStyle = COLORS[color];
    this.ctx.lineWidth = 2;
    
    this.ctx.beginPath();
    this.ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    this.ctx.stroke();
    
    this.ctx.beginPath();
    this.ctx.arc(cx, cy, radius * 0.6, 0, Math.PI * 2);
    this.ctx.stroke();
    
    this.ctx.beginPath();
    this.ctx.arc(cx, cy - radius * 0.3, radius * 0.2, 0, Math.PI * 2);
    this.ctx.fill();
  }

  drawCapsuleBlock(x: number, y: number, size: number, color: Color): void {
    if (!color) return;
    this.ctx.strokeStyle = COLORS[color];
    this.ctx.lineWidth = 2;
    
    this.ctx.beginPath();
    this.ctx.roundRect(x, y, size, size, 4);
    this.ctx.stroke();
    
    this.ctx.beginPath();
    this.ctx.roundRect(x + 4, y + 4, size - 8, size - 8, 2);
    this.ctx.stroke();
  }

  drawCapsule(): void {
    if (!this.currentCapsule) return;
    
    const offsetX = 20;
    const offsetY = 50;
    
    const orientation = getOrientation(this.currentCapsule.rotationState);
    const effectiveHalves = getHalvesForRotation(this.currentCapsule.halves, this.currentCapsule.rotationState);
    
    const blocks = this.getCapsuleBlocks(
      this.currentCapsule.x,
      this.currentCapsule.y,
      orientation
    );
    
    for (let i = 0; i < blocks.length; i++) {
      const { x, y } = blocks[i];
      if (y >= -1 && y < GRID_HEIGHT) {
        this.drawBlock(
          offsetX + x * BLOCK_SIZE,
          offsetY + y * BLOCK_SIZE,
          effectiveHalves[i]!,
          false
        );
      }
    }
  }

  drawUI(): void {
    this.ctx.fillStyle = COLORS.text;
    this.ctx.font = '14px "Courier New", monospace';
    
    this.ctx.fillText(`SCORE: ${this.score}`, 20, 20);
    this.ctx.fillText(`LEVEL: ${this.virusLevel}`, 20, 40);
    this.ctx.fillText(`SPEED: ${this.speed}`, 20, 60);
    
    const offsetX = 20 + GRID_WIDTH * BLOCK_SIZE + 10;
    this.ctx.fillText('CONTROLS:', offsetX, 20);
    this.ctx.fillText('← → Move', offsetX, 40);
    this.ctx.fillText('↑ Rotate', offsetX, 60);
    this.ctx.fillText('↓ Soft Drop', offsetX, 80);
    this.ctx.fillText('SPACE Hard Drop', offsetX, 100);
  }

  drawGameOver(): void {
    this.ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
    this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    
    this.ctx.fillStyle = COLORS.bottleBorder;
    this.ctx.font = 'bold 32px "Courier New", monospace';
    this.ctx.textAlign = 'center';
    this.ctx.fillText('GAME OVER', this.canvas.width / 2, this.canvas.height / 2 - 20);
    
    this.ctx.fillStyle = COLORS.text;
    this.ctx.font = '18px "Courier New", monospace';
    this.ctx.fillText(`Final Score: ${this.score}`, this.canvas.width / 2, this.canvas.height / 2 + 20);
    
    this.ctx.font = '14px "Courier New", monospace';
    this.ctx.fillText('Press RESET to play again', this.canvas.width / 2, this.canvas.height / 2 + 50);
    
    this.ctx.textAlign = 'left';
  }
}

// Initialize game when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
  new Bloxy();
});
