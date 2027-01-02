import React, { useEffect, useRef } from 'react';
import {
  BoardCoord,
  ChessMove,
  ChessPiece,
  ChessState,
  coordsEqual,
  coordToAlgebraic,
  findKingCoord,
  getPowerMeta,
  PieceType,
  PowerId,
} from '../game/chessEngine';
import { BoardTheme } from '../game/boards';
import { getPieceSpriteCanvas, ParticlePool } from '../game/pixelSprites';

export interface ActiveMoveAnim {
  move: ChessMove;
  elapsed: number;
  duration: number;
  impactTriggered: boolean;
}

export interface ActivePowerAnim {
  powerId: PowerId;
  casterColor: 'w' | 'b';
  targetCoord: BoardCoord;
  destCoord?: BoardCoord;
  targetPiece?: ChessPiece;
  elapsed: number;
  duration: number;
  impactTriggered: boolean;
}

export interface DefeatedPieceKO {
  piece: ChessPiece;
  row: number;
  col: number;
  vx: number;
  vy: number;
  offsetX: number;
  offsetY: number;
  rotation: number;
  flashTimer: number;
  shakeTimer: number;
  shakeDuration: number;
  shatterBurstFired: boolean;
  accentColor: string;
  elapsed: number;
  duration: number;
}

export interface CombatSlashEffect {
  x: number;
  y: number;
  color: string;
  elapsed: number;
  duration: number;
}

export interface BoardLayoutRect {
  x: number;
  y: number;
  size: number;
  tileSize: number;
  frameInset: number;
  viewportWidth: number;
  viewportHeight: number;
}

interface PixelChessCanvasProps {
  gameState: 'title' | 'playing' | 'paused' | 'gameover';
  chessState: ChessState;
  boardTheme: BoardTheme;
  previewBackRank: PieceType[];
  selectedSquare: BoardCoord | null;
  legalMovesForSelected: ChessMove[];
  armedPower: PowerId | null;
  powerTargetSquares: BoardCoord[];
  swapSourceSquare: BoardCoord | null;
  swapPartnerSquares: BoardCoord[];
  cursorSquare: BoardCoord;
  hintMove: ChessMove | null;
  flipped: boolean;
  activeAnimRef: React.MutableRefObject<ActiveMoveAnim | null>;
  activePowerAnimRef: React.MutableRefObject<ActivePowerAnim | null>;
  onSquareClick: (coord: BoardCoord) => void;
  onHoverSquare: (coord: BoardCoord | null) => void;
  onMoveAnimationComplete: (move: ChessMove) => void;
  onPowerAnimationComplete: (anim: ActivePowerAnim) => void;
  onBoardLayoutChange?: (layout: BoardLayoutRect) => void;
  mobileTopReserve?: number;
  mobileBottomReserve?: number;
}

export const PixelChessCanvas: React.FC<PixelChessCanvasProps> = ({
  gameState,
  chessState,
  boardTheme,
  previewBackRank,
  selectedSquare,
  legalMovesForSelected,
  armedPower,
  powerTargetSquares,
  swapSourceSquare,
  swapPartnerSquares,
  cursorSquare,
  hintMove,
  flipped,
  activeAnimRef,
  activePowerAnimRef,
  onSquareClick,
  onHoverSquare,
  onMoveAnimationComplete,
  onPowerAnimationComplete,
  onBoardLayoutChange,
  mobileTopReserve = 120,
  mobileBottomReserve = 152,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Store latest props in refs so the 60Hz loop never tears down or re-mounts
  const propsRef = useRef({
    gameState,
    chessState,
    boardTheme,
    previewBackRank,
    selectedSquare,
    legalMovesForSelected,
    armedPower,
    powerTargetSquares,
    swapSourceSquare,
    swapPartnerSquares,
    cursorSquare,
    hintMove,
    flipped,
    onSquareClick,
    onHoverSquare,
    onMoveAnimationComplete,
    onPowerAnimationComplete,
    onBoardLayoutChange,
    mobileTopReserve,
    mobileBottomReserve,
  });

  useEffect(() => {
    propsRef.current = {
      gameState,
      chessState,
      boardTheme,
      previewBackRank,
      selectedSquare,
      legalMovesForSelected,
      armedPower,
      powerTargetSquares,
      swapSourceSquare,
      swapPartnerSquares,
      cursorSquare,
      hintMove,
      flipped,
      onSquareClick,
      onHoverSquare,
      onMoveAnimationComplete,
      onPowerAnimationComplete,
      onBoardLayoutChange,
      mobileTopReserve,
      mobileBottomReserve,
    };
  }, [
    gameState,
    chessState,
    boardTheme,
    previewBackRank,
    selectedSquare,
    legalMovesForSelected,
    armedPower,
    powerTargetSquares,
    swapSourceSquare,
    swapPartnerSquares,
    cursorSquare,
    hintMove,
    flipped,
    onSquareClick,
    onHoverSquare,
    onMoveAnimationComplete,
    onPowerAnimationComplete,
    onBoardLayoutChange,
    mobileTopReserve,
    mobileBottomReserve,
  ]);

  // Persistent simulation state inside the canvas loop
  const simRef = useRef({
    time: 0,
    hitstopTimer: 0,
    cameraTrauma: 0,
    emberSpawnAccum: 0,
    mouseNormX: 0,
    mouseNormY: 0,
    hoveredSquare: null as BoardCoord | null,
    boardRect: { x: 0, y: 0, size: 512, tileSize: 64 },
    particles: new ParticlePool(),
    koList: [] as DefeatedPieceKO[],
    slashes: [] as CombatSlashEffect[],
    landingSquashMap: new Map<string, { scaleX: number; scaleY: number }>(),
    brickPatternKey: '',
    brickPattern: null as CanvasPattern | null,
  });

  // Clear transient combat VFX & hover state on title return or fresh match reset
  const updateCanvasSizeRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    updateCanvasSizeRef.current?.();
  }, [gameState, mobileTopReserve, mobileBottomReserve]);

  useEffect(() => {
    if (gameState === 'title' || chessState.history.length === 0) {
      const sim = simRef.current;
      sim.koList.length = 0;
      sim.slashes.length = 0;
      sim.landingSquashMap.clear();
      sim.hitstopTimer = 0;
      sim.cameraTrauma = 0;
      if (sim.hoveredSquare !== null) {
        sim.hoveredSquare = null;
        propsRef.current.onHoverSquare(null);
      }
    }
  }, [gameState, chessState.history.length]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = container.clientWidth || window.innerWidth;
    let height = container.clientHeight || window.innerHeight;

    const updateCanvasSize = () => {
      if (!container || !canvas) return;
      const rect = container.getBoundingClientRect();
      width = Math.max(320, Math.floor(rect.width));
      height = Math.max(320, Math.floor(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.imageSmoothingEnabled = false;

      // Compute optimal centered board geometry leaving room for carved frame + perimeter HUD
      const isCompact = width < 1024;
      let tileSize: number;
      let boardSize: number;
      let boardX: number;
      let boardY: number;
      let frameInset: number;

      if (isCompact) {
        const isPlayingLike = propsRef.current.gameState !== 'title';
        const topSafe = isPlayingLike ? Math.max(12, propsRef.current.mobileTopReserve) : 20;
        const bottomSafe = isPlayingLike ? Math.max(12, propsRef.current.mobileBottomReserve) : 20;
        const sideMargin = 10;
        const safeW = Math.max(160, width - sideMargin * 2);
        const safeH = Math.max(160, height - topSafe - bottomSafe);
        // Solve for max crisp square tileSize such that boardSize + 2*frameInset fits inside safeW x safeH
        const approxFrame = (ts: number) => Math.max(16, Math.floor(ts * 0.34)) + 6;
        const maxCompactTile = width >= 768 ? 104 : 80;
        let ts = Math.min(maxCompactTile, Math.floor(Math.min(safeW, safeH) / 8));
        while (ts > 20 && ts * 8 + approxFrame(ts) * 2 > Math.min(safeW, safeH)) {
          ts -= 1;
        }
        // Prefer even pixel tiles for crisp sprite alignment while still guaranteeing fit
        if (ts > 20 && ts % 2 === 1) ts -= 1;
        tileSize = Math.max(20, ts);
        boardSize = tileSize * 8;
        frameInset = approxFrame(tileSize);
        boardX = Math.floor((width - boardSize) * 0.5);
        boardY = Math.floor(topSafe + Math.max(frameInset, (safeH - boardSize) * 0.5));
        // Final clamp so outer frame bottom never crosses into bottom controls
        const maxBoardY = height - bottomSafe - boardSize - frameInset;
        if (boardY > maxBoardY) boardY = Math.max(topSafe + frameInset, maxBoardY);
      } else {
        const isPlayingLike = propsRef.current.gameState !== 'title';
        const topSafe = isPlayingLike ? 82 : 20;
        const bottomSafe = isPlayingLike ? 116 : 20;
        const outerPad = 16;
        const leftDockW = isPlayingLike ? 320 : 0;
        const rightDockW = isPlayingLike ? (width >= 1280 ? 268 : 256) : 0;
        const centerLeft = isPlayingLike ? outerPad + leftDockW : 0;
        const centerW = isPlayingLike
          ? Math.max(256, width - outerPad * 2 - leftDockW - rightDockW)
          : width;
        const availW = isPlayingLike ? Math.max(256, centerW - 24) : width - 60;
        const availH = Math.max(256, height - topSafe - bottomSafe);
        const approxFrame = (ts: number) => Math.max(18, Math.floor(ts * 0.34)) + 6;
        const maxBoardSpan = Math.min(availW, availH);
        let ts = Math.min(80, Math.floor(Math.min(maxBoardSpan, 680) / 8 / 4) * 4);
        while (ts > 32 && ts * 8 + approxFrame(ts) * 2 > maxBoardSpan) {
          ts -= 4;
        }
        tileSize = Math.max(32, ts);
        boardSize = tileSize * 8;
        frameInset = approxFrame(tileSize);
        boardX = Math.floor(centerLeft + (centerW - boardSize) * 0.5);
        boardY = isPlayingLike
          ? Math.floor(topSafe + frameInset + Math.max(0, Math.min(18, (availH - boardSize - frameInset * 2) * 0.2)))
          : Math.floor(topSafe + Math.max(0, (availH - boardSize) * 0.5));
      }

      simRef.current.boardRect = {
        x: boardX,
        y: boardY,
        size: boardSize,
        tileSize,
      };
      propsRef.current.onBoardLayoutChange?.({
        x: boardX,
        y: boardY,
        size: boardSize,
        tileSize,
        frameInset,
        viewportWidth: width,
        viewportHeight: height,
      });
    };

    updateCanvasSizeRef.current = updateCanvasSize;
    updateCanvasSize();
    const resizeObserver = new ResizeObserver(() => updateCanvasSize());
    resizeObserver.observe(container);

    const screenToBoardSquare = (clientX: number, clientY: number): BoardCoord | null => {
      const rect = canvas.getBoundingClientRect();
      const px = clientX - rect.left;
      const py = clientY - rect.top;
      const { x, y, size, tileSize } = simRef.current.boardRect;
      if (px < x || px >= x + size || py < y || py >= y + size) return null;

      const visualCol = Math.floor((px - x) / tileSize);
      const visualRow = Math.floor((py - y) / tileSize);
      const isFlipped = propsRef.current.flipped;
      const row = isFlipped ? 7 - visualRow : visualRow;
      const col = isFlipped ? 7 - visualCol : visualCol;
      if (row < 0 || row > 7 || col < 0 || col > 7) return null;
      return { row, col };
    };

    const handlePointerMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      simRef.current.mouseNormX = ((e.clientX - rect.left) / Math.max(1, rect.width) - 0.5) * 2;
      simRef.current.mouseNormY = ((e.clientY - rect.top) / Math.max(1, rect.height) - 0.5) * 2;

      if (propsRef.current.gameState !== 'playing') return;
      const sq = screenToBoardSquare(e.clientX, e.clientY);
      const prev = simRef.current.hoveredSquare;
      if (!coordsEqual(sq, prev)) {
        simRef.current.hoveredSquare = sq;
        propsRef.current.onHoverSquare(sq);
      }
    };

    const handlePointerDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      if (propsRef.current.gameState !== 'playing') return;
      const sq = screenToBoardSquare(e.clientX, e.clientY);
      if (sq) {
        propsRef.current.onSquareClick(sq);
      }
    };

    const handlePointerLeave = () => {
      if (simRef.current.hoveredSquare !== null) {
        simRef.current.hoveredSquare = null;
        propsRef.current.onHoverSquare(null);
      }
    };

    canvas.addEventListener('pointermove', handlePointerMove);
    canvas.addEventListener('pointerdown', handlePointerDown);
    canvas.addEventListener('pointerleave', handlePointerLeave);

    const boardCoordToScreenCenter = (coord: BoardCoord): { cx: number; cy: number } => {
      const { x, y, tileSize } = simRef.current.boardRect;
      const isFlipped = propsRef.current.flipped;
      const vRow = isFlipped ? 7 - coord.row : coord.row;
      const vCol = isFlipped ? 7 - coord.col : coord.col;
      return {
        cx: x + vCol * tileSize + tileSize * 0.5,
        cy: y + vRow * tileSize + tileSize * 0.5,
      };
    };

    let lastTime = performance.now();
    let rafId = 0;

    const renderLoop = (now: number) => {
      const rawDt = Math.max(0, (now - lastTime) / 1000);
      lastTime = now;
      // Clamp dt to <= 0.05s per game craft guidelines
      const dt = Math.min(rawDt, 0.05);
      const sim = simRef.current;
      const currentProps = propsRef.current;
      const isPaused = currentProps.gameState === 'paused';

      if (!isPaused) {
        sim.time += dt;
      }

      // Hitstop freeze timer: rendering & camera shake tick in real dt while simDt pauses
      let simDt = isPaused ? 0 : dt;
      if (sim.hitstopTimer > 0) {
        sim.hitstopTimer = Math.max(0, sim.hitstopTimer - dt);
        simDt = 0;
      }

      // Update decaying trauma camera shake
      if (sim.cameraTrauma > 0) {
        sim.cameraTrauma = Math.max(0, sim.cameraTrauma - dt * 2.1);
      }

      // Spawn themed ambient board particles (embers, frost snow, fireflies, magma, stardust)
      const theme = currentProps.boardTheme;
      if (!isPaused) {
        sim.emberSpawnAccum += dt;
        if (sim.emberSpawnAccum >= 0.085) {
          sim.emberSpawnAccum = 0;
          const isFalling = theme.ambientDriftVy[0] > 0;
          const px = isFalling
            ? Math.random() * width
            : (Math.random() < 0.5 ? width * 0.14 : width * 0.86) + (Math.random() * 44 - 22);
          const py = isFalling ? -8 : height * 0.78 + (Math.random() * 24 - 12);
          const [vyMin, vyMax] = theme.ambientDriftVy;
          const vy = vyMin + Math.random() * (vyMax - vyMin);
          const pColor =
            theme.ambientParticleColors[
              Math.floor(Math.random() * theme.ambientParticleColors.length)
            ];
          sim.particles.spawn(
            px,
            py,
            Math.random() * 24 - 12,
            vy,
            Math.random() < 0.5 ? 3 : 4,
            pColor,
            1.6 + Math.random() * 1.4,
            theme.ambientGravity
          );
        }
        sim.particles.update(dt);
      }

      // Update active move / battle animation
      const activeAnim = activeAnimRef.current;
      if (activeAnim && simDt > 0) {
        activeAnim.elapsed += simDt;
        const progress = Math.min(1, activeAnim.elapsed / activeAnim.duration);

        // Trigger heavy combat impact at 58% of capture lunge
        if (
          activeAnim.move.captured &&
          !activeAnim.impactTriggered &&
          progress >= 0.58
        ) {
          activeAnim.impactTriggered = true;
          const targetCoord =
            activeAnim.move.isEnPassant && activeAnim.move.enPassantCapturedCoord
              ? activeAnim.move.enPassantCapturedCoord
              : activeAnim.move.to;
          const { cx, cy } = boardCoordToScreenCenter(targetCoord);
          const dirX = Math.sign(activeAnim.move.to.col - activeAnim.move.from.col) || 1;
          const dirY = Math.sign(activeAnim.move.to.row - activeAnim.move.from.row) || -1;

          // Trigger 65ms sim hitstop + trauma camera shake + slash + KO topple
          sim.hitstopTimer = 0.065;
          sim.cameraTrauma = 0.68;

          const attackerAccent = activeAnim.move.piece.color === 'w' ? '#3be8ff' : '#ff3b7d';
          sim.slashes.push({
            x: cx,
            y: cy,
            color: attackerAccent,
            elapsed: 0,
            duration: 0.28,
          });

          sim.koList.push({
            piece: activeAnim.move.captured,
            row: targetCoord.row,
            col: targetCoord.col,
            vx: dirX * 105,
            vy: dirY * 55 - 118,
            offsetX: 0,
            offsetY: 0,
            rotation: dirX * 1.45,
            flashTimer: 0.08,
            shakeTimer: 0.14,
            shakeDuration: 0.14,
            shatterBurstFired: false,
            accentColor: attackerAccent,
            elapsed: 0,
            duration: 0.38,
          });

          const burstColors =
            activeAnim.move.captured.color === 'w'
              ? ['#ffffff', '#fde047', '#faf5e8', attackerAccent]
              : ['#ffffff', '#fde047', '#ff3b7d', '#b469ff'];
          sim.particles.spawnBurst(cx, cy, 18, burstColors, 55, 165, 3, 5, 0.22, 0.48, 190);
        }

        if (progress >= 1) {
          const completedMove = activeAnim.move;
          activeAnimRef.current = null;
          // Apply landing squash-and-stretch to the landed piece
          sim.landingSquashMap.set(completedMove.piece.id, {
            scaleX: 1.24,
            scaleY: 0.76,
          });
          const { cx, cy } = boardCoordToScreenCenter(completedMove.to);
          sim.particles.spawnBurst(
            cx,
            cy + sim.boardRect.tileSize * 0.28,
            7,
            ['#dfd3b8', '#f5b83d', '#3be8ff'],
            18,
            58,
            2,
            4,
            0.18,
            0.36,
            40
          );
          currentProps.onMoveAnimationComplete(completedMove);
        }
      }

      // Update active Arcane Power spell animation
      const powerAnim = activePowerAnimRef.current;
      if (powerAnim && simDt > 0) {
        powerAnim.elapsed += simDt;
        const pProg = Math.min(1, powerAnim.elapsed / powerAnim.duration);

        if (!powerAnim.impactTriggered && pProg >= 0.45) {
          powerAnim.impactTriggered = true;
          const { cx, cy } = boardCoordToScreenCenter(powerAnim.targetCoord);

          if (powerAnim.powerId === 'aegis_ward') {
            sim.particles.spawnBurst(
              cx,
              cy,
              22,
              ['#f5b83d', '#fff3c4', '#ffffff'],
              35,
              115,
              3,
              5,
              0.3,
              0.65,
              -20
            );
          } else if (powerAnim.powerId === 'transmute') {
            sim.particles.spawnBurst(
              cx,
              cy,
              28,
              ['#34d399', '#f5b83d', '#a7f3d0', '#ffffff'],
              45,
              140,
              3,
              5,
              0.32,
              0.7,
              -35
            );
          } else if (powerAnim.powerId === 'frost_bind') {
            sim.hitstopTimer = 0.04;
            sim.cameraTrauma = 0.35;
            sim.particles.spawnBurst(
              cx,
              cy,
              26,
              ['#67d4ff', '#bae8ff', '#ffffff', '#38bdf8'],
              40,
              140,
              3,
              6,
              0.3,
              0.7,
              90
            );
          } else if (powerAnim.powerId === 'shadow_swap') {
            sim.particles.spawnBurst(
              cx,
              cy,
              20,
              ['#c084fc', '#3be8ff', '#f0abfc'],
              40,
              130,
              3,
              5,
              0.25,
              0.55,
              0
            );
            if (powerAnim.destCoord) {
              const destPt = boardCoordToScreenCenter(powerAnim.destCoord);
              sim.particles.spawnBurst(
                destPt.cx,
                destPt.cy,
                22,
                ['#e879f9', '#f5b83d', '#ffffff'],
                45,
                145,
                3,
                5,
                0.28,
                0.6,
                0
              );
            }
          } else if (powerAnim.powerId === 'soul_revive') {
            sim.cameraTrauma = 0.28;
            sim.particles.spawnBurst(
              cx,
              cy,
              28,
              ['#fbbf24', '#fffbeb', '#fde047', '#3be8ff'],
              45,
              150,
              3,
              6,
              0.3,
              0.68,
              -90
            );
          } else if (powerAnim.powerId === 'meteor_strike') {
            sim.hitstopTimer = 0.08;
            sim.cameraTrauma = 0.9;
            sim.particles.spawnBurst(
              cx,
              cy,
              42,
              ['#ff5c39', '#fde047', '#ffffff', '#67d4ff'],
              70,
              240,
              4,
              7,
              0.34,
              0.82,
              210
            );
            if (powerAnim.targetPiece) {
              sim.koList.push({
                piece: powerAnim.targetPiece,
                row: powerAnim.targetCoord.row,
                col: powerAnim.targetCoord.col,
                vx: (Math.random() < 0.5 ? -1 : 1) * 115,
                vy: -155,
                offsetX: 0,
                offsetY: 0,
                rotation: 2.1,
                flashTimer: 0.1,
                shakeTimer: 0.14,
                shakeDuration: 0.14,
                shatterBurstFired: false,
                accentColor: '#ff5c39',
                elapsed: 0,
                duration: 0.42,
              });
            }
          }
        }

        if (pProg >= 1) {
          const finishedPower = powerAnim;
          activePowerAnimRef.current = null;
          currentProps.onPowerAnimationComplete(finishedPower);
        }
      }

      // Update KO defeated pieces (pre-removal high-contrast shake -> shatter burst -> knockback)
      for (let i = sim.koList.length - 1; i >= 0; i--) {
        const ko = sim.koList[i];
        if (ko.flashTimer > 0) ko.flashTimer = Math.max(0, ko.flashTimer - dt);

        if (ko.shakeTimer > 0) {
          // Tick the in-place recoil shake in real dt so it vibrates sharply even during hitstop
          ko.shakeTimer = Math.max(0, ko.shakeTimer - dt);
          if (!isPaused && Math.random() < 0.55) {
            const { cx, cy } = boardCoordToScreenCenter({ row: ko.row, col: ko.col });
            sim.particles.spawn(
              cx + (Math.random() * 2 - 1) * sim.boardRect.tileSize * 0.25,
              cy + (Math.random() * 2 - 1) * sim.boardRect.tileSize * 0.25,
              (Math.random() * 2 - 1) * 140,
              (Math.random() * 2 - 1) * 140 - 40,
              Math.random() < 0.5 ? 3 : 4,
              Math.random() < 0.55 ? '#ffffff' : ko.accentColor,
              0.16 + Math.random() * 0.16,
              140
            );
          }
          if (ko.shakeTimer === 0 && !ko.shatterBurstFired) {
            ko.shatterBurstFired = true;
            const { cx, cy } = boardCoordToScreenCenter({ row: ko.row, col: ko.col });
            const shatterColors =
              ko.piece.color === 'w'
                ? ['#ffffff', '#fde047', ko.accentColor, '#141022']
                : ['#ffffff', '#fde047', ko.accentColor, '#09070f'];
            sim.particles.spawnBurst(cx, cy, 20, shatterColors, 75, 220, 3, 6, 0.24, 0.56, 260);
          }
          continue;
        }

        if (simDt > 0) {
          ko.elapsed += simDt;
          ko.vy += 380 * simDt;
          ko.offsetX += ko.vx * simDt;
          ko.offsetY += ko.vy * simDt;
          if (ko.elapsed >= ko.duration) {
            sim.koList.splice(i, 1);
          }
        }
      }

      for (let i = sim.slashes.length - 1; i >= 0; i--) {
        const sl = sim.slashes[i];
        sl.elapsed += dt;
        if (sl.elapsed >= sl.duration) {
          sim.slashes.splice(i, 1);
        }
      }

      // Exponentially damp squash-and-stretch back to (1, 1)
      sim.landingSquashMap.forEach((sq, id) => {
        sq.scaleX += (1 - sq.scaleX) * Math.min(1, dt * 14);
        sq.scaleY += (1 - sq.scaleY) * Math.min(1, dt * 14);
        if (Math.abs(1 - sq.scaleX) < 0.01 && Math.abs(1 - sq.scaleY) < 0.01) {
          sim.landingSquashMap.delete(id);
        }
      });

      // --- BEGIN DRAWING ---
      ctx.save();
      ctx.imageSmoothingEnabled = false;

      // 1. Deep Themed Backdrop + Cached Repeating Stone Brick Pattern (1 draw call vs ~1150)
      const patternKey = `${theme.backdropBg}_${theme.brickBg}`;
      if (sim.brickPatternKey !== patternKey) {
        sim.brickPatternKey = patternKey;
        const pCanvas = document.createElement('canvas');
        pCanvas.width = 48;
        pCanvas.height = 48;
        const pCtx = pCanvas.getContext('2d');
        if (pCtx) {
          pCtx.fillStyle = theme.backdropBg;
          pCtx.fillRect(0, 0, 48, 48);
          pCtx.fillStyle = theme.brickBg;
          pCtx.fillRect(0, 0, 46, 22);
          pCtx.fillRect(24, 24, 24, 22);
          pCtx.fillRect(0, 24, 22, 22);
          sim.brickPattern = ctx.createPattern(pCanvas, 'repeat');
        }
      }
      ctx.fillStyle = sim.brickPattern ?? theme.backdropBg;
      ctx.fillRect(0, 0, width, height);

      if (currentProps.gameState === 'title') {
        // TITLE SCREEN STAGE: Left 42% is calm negative space,
        // Right 58% showcases an interactive parallax Pixel-Art Board Diorama using the selected Board Theme
        const grad = ctx.createLinearGradient(0, 0, width, 0);
        grad.addColorStop(0, 'rgba(9, 8, 14, 0.97)');
        grad.addColorStop(0.44, 'rgba(9, 8, 14, 0.88)');
        grad.addColorStop(0.76, 'rgba(18, 14, 30, 0.30)');
        grad.addColorStop(1, 'rgba(9, 8, 14, 0.72)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, width, height);

        const parX = sim.mouseNormX * 14;
        const parY = sim.mouseNormY * 10;
        const stageCenterX = Math.floor(width * 0.70 + parX);
        const stageCenterY = Math.floor(height * 0.50 + parY);
        const isoTile = Math.min(68, Math.max(44, Math.floor(width * 0.045)));

        // Radiant sanctum floor circle in theme accent
        ctx.strokeStyle = theme.frameAccent;
        ctx.globalAlpha = 0.28;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(stageCenterX, stageCenterY, isoTile * 3.1, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;

        // 4x4 Hero Diorama Board on Title Screen reflecting selected board theme + new Champion & Arcanist pieces
        const dSize = isoTile * 4;
        const dx0 = Math.floor(stageCenterX - dSize * 0.5);
        const dy0 = Math.floor(stageCenterY - dSize * 0.5);

        ctx.fillStyle = theme.frameInner;
        ctx.fillRect(dx0 - 12, dy0 - 12, dSize + 24, dSize + 24);
        ctx.strokeStyle = theme.frameAccent;
        ctx.lineWidth = 4;
        ctx.strokeRect(dx0 - 10, dy0 - 10, dSize + 20, dSize + 20);

        for (let r = 0; r < 4; r++) {
          for (let c = 0; c < 4; c++) {
            const isLight = (r + c) % 2 === 0;
            ctx.fillStyle = isLight ? theme.lightTile : theme.darkTile;
            ctx.fillRect(dx0 + c * isoTile, dy0 + r * isoTile, isoTile, isoTile);
          }
        }

        // Draw animated Solaris & Umbralis units dynamically pulled from previewBackRank
        const frame: 0 | 1 = Math.floor(sim.time * 2.4) % 2 === 0 ? 0 : 1;
        const pRank = currentProps.previewBackRank;
        const unitA: PieceType = pRank[0] ?? 's';
        const unitB: PieceType = pRank[2] ?? 'c';
        const unitC: PieceType = pRank[5] ?? 'v';
        const showcasePieces: { color: 'w' | 'b'; type: PieceType; r: number; c: number }[] = [
          { color: 'b', type: 'k', r: 0, c: 2 },
          { color: 'b', type: unitA, r: 0, c: 0 },
          { color: 'b', type: unitC, r: 1, c: 1 },
          { color: 'b', type: unitB, r: 1, c: 3 },
          { color: 'w', type: 'k', r: 3, c: 1 },
          { color: 'w', type: unitA, r: 3, c: 3 },
          { color: 'w', type: unitC, r: 2, c: 2 },
          { color: 'w', type: unitB, r: 2, c: 0 },
        ];

        for (const sp of showcasePieces) {
          const sprite = getPieceSpriteCanvas(sp.color, sp.type, frame, false);
          const px = dx0 + sp.c * isoTile;
          const py = dy0 + sp.r * isoTile;
          const bob = Math.round(Math.sin(sim.time * 3.5 + sp.r * 2 + sp.c) * 3);
          ctx.fillStyle = 'rgba(8, 6, 14, 0.55)';
          ctx.fillRect(px + 8, py + isoTile - 12, isoTile - 16, 6);
          ctx.drawImage(sprite, px + 4, py - 6 + bob, isoTile - 8, isoTile - 8);
        }

        sim.particles.draw(ctx);
        ctx.restore();
        rafId = requestAnimationFrame(renderLoop);
        return;
      }

      // Apply decaying trauma * trauma camera shake
      const shakeMag = sim.cameraTrauma * sim.cameraTrauma * 14;
      const shakeX = Math.round((Math.random() * 2 - 1) * shakeMag);
      const shakeY = Math.round((Math.random() * 2 - 1) * shakeMag);
      ctx.translate(shakeX, shakeY);

      // Draw background ambient particles behind the board
      sim.particles.draw(ctx);

      const { x: bx, y: by, size: bSize, tileSize } = sim.boardRect;
      const borderThickness = Math.max(18, Math.floor(tileSize * 0.34));

      // 2. Outer Carved Board Frame in Active Theme Palette
      ctx.fillStyle = theme.frameOuter;
      ctx.fillRect(
        bx - borderThickness - 6,
        by - borderThickness - 6,
        bSize + (borderThickness + 6) * 2,
        bSize + (borderThickness + 6) * 2
      );

      ctx.fillStyle = theme.frameInner;
      ctx.fillRect(
        bx - borderThickness,
        by - borderThickness,
        bSize + borderThickness * 2,
        bSize + borderThickness * 2
      );

      ctx.strokeStyle = theme.frameAccent;
      ctx.lineWidth = 3;
      ctx.strokeRect(
        bx - borderThickness + 3,
        by - borderThickness + 3,
        bSize + (borderThickness - 3) * 2,
        bSize + (borderThickness - 3) * 2
      );

      // Corner Frame Studs
      const studSize = 8;
      const corners = [
        [bx - borderThickness + 6, by - borderThickness + 6],
        [bx + bSize + borderThickness - 14, by - borderThickness + 6],
        [bx - borderThickness + 6, by + bSize + borderThickness - 14],
        [bx + bSize + borderThickness - 14, by + bSize + borderThickness - 14],
      ];
      ctx.fillStyle = theme.studColor;
      for (const [cx, cy] of corners) {
        ctx.fillRect(cx, cy, studSize, studSize);
      }

      // Coordinate Rank & File Labels etched in theme coord color
      ctx.fillStyle = theme.coordColor;
      ctx.font = `700 ${Math.max(10, Math.floor(borderThickness * 0.48))}px "JetBrains Mono", monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const files = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
      for (let i = 0; i < 8; i++) {
        const fileLabel = currentProps.flipped ? files[7 - i] : files[i];
        const rankLabel = currentProps.flipped ? `${i + 1}` : `${8 - i}`;
        const tx = bx + i * tileSize + tileSize * 0.5;
        const ty = by + i * tileSize + tileSize * 0.5;
        ctx.fillText(fileLabel.toUpperCase(), tx, by + bSize + borderThickness * 0.52);
        ctx.fillText(rankLabel, bx - borderThickness * 0.52, ty);
      }

      const state = currentProps.chessState;
      const lastMove = state.history.length > 0 ? state.history[state.history.length - 1] : null;
      const checkedKingCoord = state.inCheck ? findKingCoord(state.board, state.turn) : null;

      // 3. Draw 8x8 Pixel-Textured Sanctum Tiles in Active Board Theme
      for (let vRow = 0; vRow < 8; vRow++) {
        for (let vCol = 0; vCol < 8; vCol++) {
          const row = currentProps.flipped ? 7 - vRow : vRow;
          const col = currentProps.flipped ? 7 - vCol : vCol;
          const tx = bx + vCol * tileSize;
          const ty = by + vRow * tileSize;
          const isLight = (row + col) % 2 === 0;

          // Base stone tile fill
          ctx.fillStyle = isLight ? theme.lightTile : theme.darkTile;
          ctx.fillRect(tx, ty, tileSize, tileSize);

          // Inner pixel bevel for tactile 16-bit tile texture
          ctx.fillStyle = isLight ? theme.lightBevelTop : theme.darkBevelTop;
          ctx.fillRect(tx, ty, tileSize, 3);
          ctx.fillRect(tx, ty, 3, tileSize);
          ctx.fillStyle = isLight ? theme.lightBevelBottom : theme.darkBevelBottom;
          ctx.fillRect(tx, ty + tileSize - 3, tileSize, 3);
          ctx.fillRect(tx + tileSize - 3, ty, 3, tileSize);

          // Highlight last played move origin & destination squares subtly
          if (lastMove) {
            const isLastTo = coordsEqual(lastMove.to, { row, col });
            const isLastFrom = !isLastTo && coordsEqual(lastMove.from, { row, col });
            if (isLastTo) {
              ctx.fillStyle = isLight
                ? 'rgba(217, 155, 38, 0.34)'
                : 'rgba(245, 184, 61, 0.30)';
              ctx.fillRect(tx + 2, ty + 2, tileSize - 4, tileSize - 4);

              // Subtle crisp pixel inner rim for the arrival square
              ctx.strokeStyle = isLight
                ? 'rgba(180, 118, 16, 0.65)'
                : 'rgba(255, 232, 163, 0.58)';
              ctx.lineWidth = 2;
              ctx.strokeRect(tx + 3, ty + 3, tileSize - 6, tileSize - 6);

              // Tiny pixel corner accents for tactile 16-bit clarity
              ctx.fillStyle = 'rgba(255, 243, 196, 0.65)';
              ctx.fillRect(tx + 4, ty + 4, 3, 3);
              ctx.fillRect(tx + tileSize - 7, ty + 4, 3, 3);
              ctx.fillRect(tx + 4, ty + tileSize - 7, 3, 3);
              ctx.fillRect(tx + tileSize - 7, ty + tileSize - 7, 3, 3);
            } else if (isLastFrom) {
              ctx.fillStyle = isLight
                ? 'rgba(217, 155, 38, 0.22)'
                : 'rgba(245, 184, 61, 0.19)';
              ctx.fillRect(tx + 2, ty + 2, tileSize - 4, tileSize - 4);

              // Softer inset border + subtle origin marker for the departure square
              ctx.strokeStyle = isLight
                ? 'rgba(180, 118, 16, 0.42)'
                : 'rgba(245, 184, 61, 0.38)';
              ctx.lineWidth = 1;
              ctx.strokeRect(tx + 3.5, ty + 3.5, tileSize - 7, tileSize - 7);

              const markSize = Math.max(4, Math.floor(tileSize * 0.12));
              const mx = Math.round(tx + tileSize * 0.5 - markSize * 0.5);
              const my = Math.round(ty + tileSize * 0.5 - markSize * 0.5);
              ctx.fillStyle = isLight
                ? 'rgba(161, 102, 12, 0.36)'
                : 'rgba(255, 232, 163, 0.34)';
              ctx.fillRect(mx, my, markSize, markSize);
            }
          }

          // Highlight Tactical Hint squares if active
          if (
            currentProps.hintMove &&
            (coordsEqual(currentProps.hintMove.from, { row, col }) ||
              coordsEqual(currentProps.hintMove.to, { row, col }))
          ) {
            ctx.fillStyle = 'rgba(59, 232, 255, 0.32)';
            ctx.fillRect(tx + 2, ty + 2, tileSize - 4, tileSize - 4);
            ctx.strokeStyle = '#3be8ff';
            ctx.lineWidth = 3;
            ctx.strokeRect(tx + 3, ty + 3, tileSize - 6, tileSize - 6);
          }

          // Highlight King in Check with pulsing crimson danger rune
          if (checkedKingCoord && coordsEqual(checkedKingCoord, { row, col })) {
            const pulse = 0.55 + 0.3 * Math.sin(sim.time * 8);
            ctx.fillStyle = `rgba(239, 68, 68, ${pulse})`;
            ctx.fillRect(tx + 2, ty + 2, tileSize - 4, tileSize - 4);
            ctx.strokeStyle = '#fecaca';
            ctx.lineWidth = 2;
            ctx.strokeRect(tx + 4, ty + 4, tileSize - 8, tileSize - 8);
          }

          // Highlight currently selected square
          if (coordsEqual(currentProps.selectedSquare, { row, col })) {
            ctx.fillStyle = 'rgba(245, 184, 61, 0.45)';
            ctx.fillRect(tx + 2, ty + 2, tileSize - 4, tileSize - 4);
            ctx.strokeStyle = '#fff3c4';
            ctx.lineWidth = 3;
            ctx.strokeRect(tx + 3, ty + 3, tileSize - 6, tileSize - 6);
          }

          // Keyboard / Hover Reticle
          const isHovered = coordsEqual(sim.hoveredSquare, { row, col });
          const isCursor = coordsEqual(currentProps.cursorSquare, { row, col });
          if (isHovered || isCursor) {
            ctx.strokeStyle = isHovered ? '#f5b83d' : 'rgba(250, 245, 232, 0.65)';
            ctx.lineWidth = 2;
            const cLen = Math.max(8, Math.floor(tileSize * 0.22));
            // Draw 4 pixel corner brackets
            ctx.beginPath();
            ctx.moveTo(tx + 4, ty + 4 + cLen);
            ctx.lineTo(tx + 4, ty + 4);
            ctx.lineTo(tx + 4 + cLen, ty + 4);

            ctx.moveTo(tx + tileSize - 4 - cLen, ty + 4);
            ctx.lineTo(tx + tileSize - 4, ty + 4);
            ctx.lineTo(tx + tileSize - 4, ty + 4 + cLen);

            ctx.moveTo(tx + 4, ty + tileSize - 4 - cLen);
            ctx.lineTo(tx + 4, ty + tileSize - 4);
            ctx.lineTo(tx + 4 + cLen, ty + tileSize - 4);

            ctx.moveTo(tx + tileSize - 4 - cLen, ty + tileSize - 4);
            ctx.lineTo(tx + tileSize - 4, ty + tileSize - 4);
            ctx.lineTo(tx + tileSize - 4, ty + tileSize - 4 - cLen);
            ctx.stroke();
          }
        }
      }

      // 4. Draw Legal Move Rune Indicators OR Armed Power Targeting Overlays
      if (currentProps.armedPower) {
        const powerMeta = getPowerMeta(currentProps.armedPower);
        const pulse = 0.55 + 0.35 * Math.sin(sim.time * 7);
        const squaresToHighlight =
          currentProps.armedPower === 'shadow_swap' && currentProps.swapSourceSquare
            ? currentProps.swapPartnerSquares
            : currentProps.powerTargetSquares;

        for (const tSq of squaresToHighlight) {
          const { cx, cy } = boardCoordToScreenCenter(tSq);
          const half = tileSize * 0.42;
          ctx.save();
          ctx.globalAlpha = 0.28 + 0.14 * pulse;
          ctx.fillStyle = powerMeta.accentColor;
          ctx.fillRect(Math.round(cx - half), Math.round(cy - half), Math.round(half * 2), Math.round(half * 2));
          ctx.globalAlpha = 0.95;
          ctx.strokeStyle = powerMeta.accentColor;
          ctx.lineWidth = 3;
          ctx.strokeRect(Math.round(cx - half), Math.round(cy - half), Math.round(half * 2), Math.round(half * 2));
          ctx.restore();
        }

        if (currentProps.swapSourceSquare) {
          const { cx, cy } = boardCoordToScreenCenter(currentProps.swapSourceSquare);
          const half = tileSize * 0.44;
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 3;
          ctx.strokeRect(Math.round(cx - half), Math.round(cy - half), Math.round(half * 2), Math.round(half * 2));
        }
      } else {
        const drawnTargets = new Set<string>();
        for (const legalMove of currentProps.legalMovesForSelected) {
          const targetKey = `${legalMove.to.row},${legalMove.to.col}`;
          if (drawnTargets.has(targetKey)) continue;
          drawnTargets.add(targetKey);

          const { cx, cy } = boardCoordToScreenCenter(legalMove.to);
          if (legalMove.captured) {
            // Pulsing crimson/gold target brackets for capture squares
            const r = tileSize * 0.38;
            ctx.fillStyle = legalMove.promotion
              ? 'rgba(245, 184, 61, 0.32)'
              : 'rgba(239, 68, 68, 0.28)';
            ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
            ctx.strokeStyle = legalMove.promotion ? '#f5b83d' : '#ff3b7d';
            ctx.lineWidth = 3;
            ctx.strokeRect(Math.round(cx - r), Math.round(cy - r), Math.round(r * 2), Math.round(r * 2));
          } else if (legalMove.promotion) {
            // Royal golden ascension reticle for pawn promotion squares
            const r = tileSize * 0.34;
            ctx.fillStyle = 'rgba(245, 184, 61, 0.22)';
            ctx.fillRect(Math.round(cx - r), Math.round(cy - r), Math.round(r * 2), Math.round(r * 2));
            ctx.strokeStyle = '#f5b83d';
            ctx.lineWidth = 2.5;
            ctx.strokeRect(Math.round(cx - r), Math.round(cy - r), Math.round(r * 2), Math.round(r * 2));
            const pipRadius = Math.max(4, Math.floor(tileSize * 0.11));
            ctx.fillStyle = '#fef08a';
            ctx.fillRect(
              Math.round(cx - pipRadius),
              Math.round(cy - pipRadius),
              pipRadius * 2,
              pipRadius * 2
            );
          } else {
            // Glowing cyan/gold pixel diamond pip for valid move squares
            const pipRadius = Math.max(5, Math.floor(tileSize * 0.13));
            ctx.fillStyle = '#09070f';
            ctx.fillRect(
              Math.round(cx - pipRadius - 2),
              Math.round(cy - pipRadius - 2),
              (pipRadius + 2) * 2,
              (pipRadius + 2) * 2
            );
            ctx.fillStyle = theme.runeAccent;
            ctx.fillRect(
              Math.round(cx - pipRadius),
              Math.round(cy - pipRadius),
              pipRadius * 2,
              pipRadius * 2
            );
          }
        }
      }

      // 5. Draw Stationary Board Pieces (with idle breathing frames & landing squash)
      const animMove = activeAnimRef.current;
      const capturedCoord = animMove?.move.captured
        ? animMove.move.isEnPassant && animMove.move.enPassantCapturedCoord
          ? animMove.move.enPassantCapturedCoord
          : animMove.move.to
        : null;
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          const piece = state.board[r][c];
          if (!piece) continue;

          // Skip drawing the moving piece at its origin while animating
          if (animMove && coordsEqual(animMove.move.from, { row: r, col: c })) {
            continue;
          }
          // If a capture animation has already triggered impact, the defender is in sim.koList
          if (
            animMove &&
            animMove.impactTriggered &&
            capturedCoord &&
            coordsEqual(capturedCoord, { row: r, col: c })
          ) {
            continue;
          }

          const { cx, cy } = boardCoordToScreenCenter({ row: r, col: c });
          const phaseHash = r * 7 + c * 13;
          const idleFrame: 0 | 1 =
            Math.floor(sim.time * 2.2 + phaseHash * 0.3) % 2 === 0 ? 0 : 1;

          // Defender braces with a brief high-contrast tremble & flash right as the attacker strikes
          const animProg = animMove ? animMove.elapsed / animMove.duration : 0;
          const isBeingStruck =
            Boolean(
              animMove &&
                capturedCoord &&
                coordsEqual(capturedCoord, { row: r, col: c }) &&
                animProg >= 0.42
            );
          const braceJitterX = isBeingStruck
            ? Math.round(Math.sin(sim.time * 95) * 3)
            : 0;
          const braceFlash =
            isBeingStruck && Math.floor(sim.time * 36) % 2 === 0;

          const sprite = getPieceSpriteCanvas(piece.color, piece.type, idleFrame, braceFlash);
          const squash = sim.landingSquashMap.get(piece.id) || { scaleX: 1, scaleY: 1 };
          const baseSpriteSize = Math.floor(tileSize * 0.84);
          const drawW = Math.round(baseSpriteSize * squash.scaleX);
          const drawH = Math.round(baseSpriteSize * squash.scaleY);

          // Ground shadow oval
          ctx.fillStyle = 'rgba(7, 5, 12, 0.55)';
          ctx.fillRect(
            Math.round(cx + braceJitterX - tileSize * 0.3),
            Math.round(cy + tileSize * 0.28),
            Math.round(tileSize * 0.6),
            Math.max(4, Math.floor(tileSize * 0.1))
          );

          ctx.drawImage(
            sprite,
            Math.round(cx + braceJitterX - drawW * 0.5),
            Math.round(cy + tileSize * 0.36 - drawH),
            drawW,
            drawH
          );

          // Render Aegis Ward Golden Barrier Overlay on Shielded Pieces
          if (piece.shieldTurns && piece.shieldTurns > 0) {
            const shieldPulse = 0.65 + 0.3 * Math.sin(sim.time * 6 + phaseHash);
            ctx.save();
            ctx.strokeStyle = `rgba(245, 184, 61, ${shieldPulse})`;
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.arc(cx, cy - 2, tileSize * 0.42, 0, Math.PI * 2);
            ctx.stroke();
            ctx.fillStyle = 'rgba(245, 184, 61, 0.16)';
            ctx.fill();
            // Mini shield badge at top-right corner of tile
            const bx0 = Math.round(cx + tileSize * 0.22);
            const by0 = Math.round(cy - tileSize * 0.42);
            ctx.fillStyle = '#09070f';
            ctx.fillRect(bx0 - 1, by0 - 1, 12, 13);
            ctx.fillStyle = '#f5b83d';
            ctx.fillRect(bx0 + 1, by0 + 1, 8, 9);
            ctx.fillStyle = '#fff3c4';
            ctx.fillRect(bx0 + 3, by0 + 2, 4, 4);
            ctx.restore();
          }

          // Render Frostbind Crystalline Ice Encasement on Frozen Pieces
          if (piece.frozenTurns && piece.frozenTurns > 0) {
            ctx.save();
            const iceHalf = Math.round(tileSize * 0.38);
            ctx.fillStyle = 'rgba(103, 212, 255, 0.30)';
            ctx.fillRect(Math.round(cx - iceHalf), Math.round(cy - iceHalf), iceHalf * 2, iceHalf * 2);
            ctx.strokeStyle = '#bae8ff';
            ctx.lineWidth = 2;
            ctx.strokeRect(Math.round(cx - iceHalf), Math.round(cy - iceHalf), iceHalf * 2, iceHalf * 2);
            // Ice crystal glint
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(Math.round(cx - iceHalf + 4), Math.round(cy - iceHalf + 4), 5, 3);
            ctx.fillRect(Math.round(cx + iceHalf - 8), Math.round(cy + iceHalf - 8), 4, 4);
            ctx.restore();
          }
        }
      }

      // 6. Draw Active Moving / Attacking Piece with Parabolic Jump Arc & Squash-and-Stretch
      if (animMove) {
        const p = Math.min(1, animMove.elapsed / animMove.duration);
        // Smooth ease-out cubic interpolation
        const ease = 1 - Math.pow(1 - p, 3);
        const startPos = boardCoordToScreenCenter(animMove.move.from);
        const endPos = boardCoordToScreenCenter(animMove.move.to);

        const curX = startPos.cx + (endPos.cx - startPos.cx) * ease;
        const curY = startPos.cy + (endPos.cy - startPos.cy) * ease;
        const jumpArc = Math.sin(p * Math.PI) * (tileSize * (animMove.move.captured ? 0.58 : 0.38));

        // Takeoff stretch -> midair -> landing squash
        let scaleX = 1;
        let scaleY = 1;
        if (p < 0.25) {
          scaleX = 0.86;
          scaleY = 1.16;
        } else if (p > 0.82) {
          scaleX = 1.18;
          scaleY = 0.84;
        }

        const baseSize = Math.floor(tileSize * 0.88);
        const drawW = Math.round(baseSize * scaleX);
        const drawH = Math.round(baseSize * scaleY);
        const renderType =
          animMove.move.promotion && p >= 0.55
            ? animMove.move.promotion
            : animMove.move.piece.type;
        const sprite = getPieceSpriteCanvas(animMove.move.piece.color, renderType, 1, false);

        // Shrinking ground shadow beneath leaping piece
        const shadowScale = 1 - Math.sin(p * Math.PI) * 0.35;
        ctx.fillStyle = 'rgba(7, 5, 12, 0.45)';
        ctx.fillRect(
          Math.round(curX - tileSize * 0.28 * shadowScale),
          Math.round(curY + tileSize * 0.28),
          Math.round(tileSize * 0.56 * shadowScale),
          Math.max(4, Math.floor(tileSize * 0.09))
        );

        ctx.drawImage(
          sprite,
          Math.round(curX - drawW * 0.5),
          Math.round(curY + tileSize * 0.36 - drawH - jumpArc),
          drawW,
          drawH
        );
      }

      // 7. Draw Defeated Piece High-Contrast Shake-Before-Removal & KO Knockback
      for (const ko of sim.koList) {
        const { cx, cy } = boardCoordToScreenCenter({ row: ko.row, col: ko.col });
        const size = Math.floor(tileSize * 0.84);

        if (ko.shakeTimer > 0) {
          // Short, high-contrast on-square shake & strobing silhouette before removal
          const shakeRatio = ko.shakeTimer / Math.max(0.001, ko.shakeDuration);
          const shakeProgress = 1 - shakeRatio;
          const amp = Math.max(2, Math.round(tileSize * 0.12 * shakeRatio));
          const phase = shakeProgress * Math.PI * 10;
          const jx = Math.round(Math.sin(phase) * amp);
          const jy = Math.round(Math.cos(phase * 1.4) * Math.max(1, Math.round(amp * 0.45)));
          const strobeWhite = Math.floor(ko.shakeTimer / 0.026) % 2 === 0;

          // High-contrast impact shockwave frame around the captured piece's square
          const ringHalf = Math.round(tileSize * (0.32 + shakeProgress * 0.24));
          ctx.save();
          ctx.globalAlpha = Math.max(0.25, shakeRatio);
          ctx.fillStyle = strobeWhite ? 'rgba(255, 255, 255, 0.28)' : 'rgba(9, 7, 15, 0.42)';
          ctx.fillRect(cx - ringHalf, cy - ringHalf, ringHalf * 2, ringHalf * 2);
          ctx.strokeStyle = '#09070f';
          ctx.lineWidth = 5;
          ctx.strokeRect(cx - ringHalf, cy - ringHalf, ringHalf * 2, ringHalf * 2);
          ctx.strokeStyle = strobeWhite ? '#ffffff' : ko.accentColor;
          ctx.lineWidth = 3;
          ctx.strokeRect(cx - ringHalf, cy - ringHalf, ringHalf * 2, ringHalf * 2);
          ctx.restore();

          // Shaking captured piece with crisp recoil squash & alternating pure-white flash
          const sprite = getPieceSpriteCanvas(ko.piece.color, ko.piece.type, 0, strobeWhite);
          const drawW = Math.round(size * (strobeWhite ? 1.12 : 0.94));
          const drawH = Math.round(size * (strobeWhite ? 0.9 : 1.06));
          ctx.drawImage(
            sprite,
            Math.round(cx + jx - drawW * 0.5),
            Math.round(cy + jy + tileSize * 0.36 - drawH),
            drawW,
            drawH
          );
          continue;
        }

        const alpha = Math.max(0, 1 - ko.elapsed / ko.duration);
        const sprite = getPieceSpriteCanvas(
          ko.piece.color,
          ko.piece.type,
          0,
          ko.flashTimer > 0
        );
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(cx + ko.offsetX, cy + ko.offsetY);
        ctx.rotate((ko.elapsed / ko.duration) * ko.rotation);
        ctx.drawImage(sprite, -size * 0.5, -size * 0.5, size, size);
        ctx.restore();
      }

      // 8. Draw Pixel Combat Slash Arcs
      for (const sl of sim.slashes) {
        const prog = sl.elapsed / sl.duration;
        const radius = tileSize * (0.35 + prog * 0.55);
        ctx.save();
        ctx.globalAlpha = Math.max(0, 1 - prog);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(sl.x - radius, sl.y - radius * 0.7);
        ctx.lineTo(sl.x + radius, sl.y + radius * 0.7);
        ctx.stroke();

        ctx.strokeStyle = sl.color;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(sl.x + radius * 0.8, sl.y - radius * 0.8);
        ctx.lineTo(sl.x - radius * 0.8, sl.y + radius * 0.8);
        ctx.stroke();
        ctx.restore();
      }

      // 9. Draw Active Arcane Power Animations (Aegis Ward, Frostbind, Astral Blink, Solar Smite)
      const activePwr = activePowerAnimRef.current;
      if (activePwr) {
        const p = Math.min(1, activePwr.elapsed / activePwr.duration);
        const targetPt = boardCoordToScreenCenter(activePwr.targetCoord);

        if (activePwr.powerId === 'aegis_ward') {
          // Expanding golden concentric shield rune rings
          ctx.save();
          const r1 = tileSize * (0.25 + p * 0.72);
          ctx.globalAlpha = Math.max(0, 1 - p);
          ctx.strokeStyle = '#f5b83d';
          ctx.lineWidth = 5;
          ctx.beginPath();
          ctx.arc(targetPt.cx, targetPt.cy, r1, 0, Math.PI * 2);
          ctx.stroke();

          ctx.strokeStyle = '#fff3c4';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(targetPt.cx, targetPt.cy, r1 * 0.65, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        } else if (activePwr.powerId === 'transmute') {
          // Rotating emerald-gold alchemical transmutation circle + rising light pillar
          ctx.save();
          const alpha = Math.sin(p * Math.PI);
          const ringR = tileSize * (0.36 + 0.16 * Math.sin(p * Math.PI));
          ctx.translate(targetPt.cx, targetPt.cy);
          ctx.rotate(p * Math.PI * 1.5);
          ctx.globalAlpha = alpha * 0.95;
          ctx.strokeStyle = '#34d399';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.arc(0, 0, ringR, 0, Math.PI * 2);
          ctx.stroke();

          // Inner inscribed alchemy diamond
          ctx.strokeStyle = '#f5b83d';
          ctx.lineWidth = 3;
          const d = ringR * 0.72;
          ctx.beginPath();
          ctx.moveTo(0, -d);
          ctx.lineTo(d, 0);
          ctx.lineTo(0, d);
          ctx.lineTo(-d, 0);
          ctx.closePath();
          ctx.stroke();
          ctx.restore();

          // Ascending emerald-white metamorphosis beam
          ctx.save();
          ctx.globalAlpha = alpha * 0.55;
          const beamW = Math.round(tileSize * 0.52 * alpha);
          const beamH = Math.round(tileSize * 1.45);
          ctx.fillStyle = '#34d399';
          ctx.fillRect(
            Math.round(targetPt.cx - beamW * 0.5),
            Math.round(targetPt.cy - beamH * 0.7),
            beamW,
            beamH
          );
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(
            Math.round(targetPt.cx - Math.max(2, beamW * 0.2)),
            Math.round(targetPt.cy - beamH * 0.7),
            Math.max(4, Math.round(beamW * 0.4)),
            beamH
          );
          ctx.restore();
        } else if (activePwr.powerId === 'frost_bind') {
          // Descending pixel ice spears + crystalline frost shockwave
          ctx.save();
          const drop = (1 - Math.min(1, p * 2)) * tileSize * 1.4;
          ctx.globalAlpha = p < 0.8 ? 0.95 : (1 - p) * 5;
          ctx.fillStyle = '#bae8ff';
          for (let i = -1; i <= 1; i++) {
            const ix = Math.round(targetPt.cx + i * tileSize * 0.24);
            const iy = Math.round(targetPt.cy - drop - Math.abs(i) * 8);
            ctx.fillRect(ix - 3, iy - 16, 6, 24);
            ctx.fillStyle = '#67d4ff';
            ctx.fillRect(ix - 2, iy + 6, 4, 8);
            ctx.fillStyle = '#bae8ff';
          }
          if (p >= 0.4) {
            const ringR = tileSize * (0.2 + (p - 0.4) * 1.1);
            ctx.globalAlpha = Math.max(0, 1 - (p - 0.4) / 0.6);
            ctx.strokeStyle = '#67d4ff';
            ctx.lineWidth = 4;
            ctx.strokeRect(
              Math.round(targetPt.cx - ringR),
              Math.round(targetPt.cy - ringR),
              Math.round(ringR * 2),
              Math.round(ringR * 2)
            );
          }
          ctx.restore();
        } else if (activePwr.powerId === 'shadow_swap' && activePwr.destCoord) {
          // Twin violet/gold portals + crossed shadow ribbons swapping two friendly units
          const destPt = boardCoordToScreenCenter(activePwr.destCoord);
          ctx.save();
          const portalR = tileSize * 0.5 * Math.sin(p * Math.PI);
          [targetPt, destPt].forEach((pt, idx) => {
            ctx.strokeStyle = idx === 0 ? '#c084fc' : '#f5b83d';
            ctx.lineWidth = 4;
            ctx.beginPath();
            ctx.arc(pt.cx, pt.cy, Math.max(2, portalR), 0, Math.PI * 2);
            ctx.stroke();
          });
          ctx.globalAlpha = Math.sin(p * Math.PI);
          ctx.strokeStyle = '#e879f9';
          ctx.lineWidth = 5;
          ctx.beginPath();
          ctx.moveTo(targetPt.cx, targetPt.cy);
          ctx.lineTo(destPt.cx, destPt.cy);
          ctx.stroke();
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.restore();
        } else if (activePwr.powerId === 'soul_revive') {
          // Golden ascending resurrection pillar & halo rings
          ctx.save();
          const alpha = Math.sin(p * Math.PI);
          ctx.globalAlpha = alpha * 0.85;
          const beamW = Math.round(tileSize * (0.42 * alpha));
          ctx.fillStyle = '#fbbf24';
          ctx.fillRect(Math.round(targetPt.cx - beamW), 0, beamW * 2, Math.round(targetPt.cy + tileSize * 0.3));
          ctx.fillStyle = '#fffbeb';
          ctx.fillRect(Math.round(targetPt.cx - beamW * 0.4), 0, Math.max(4, Math.round(beamW * 0.8)), Math.round(targetPt.cy + tileSize * 0.3));
          ctx.strokeStyle = '#fde047';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(targetPt.cx, targetPt.cy, tileSize * (0.25 + p * 0.55), 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        } else if (activePwr.powerId === 'meteor_strike') {
          // Diagonal blazing pixel meteor + crater ring + icy 3x3 stun shockwave
          ctx.save();
          const impactT = 0.45;
          if (p < impactT) {
            const fp = p / impactT;
            const startX = targetPt.cx + tileSize * 2.6;
            const startY = Math.max(0, targetPt.cy - tileSize * 4.2);
            const mx = startX + (targetPt.cx - startX) * fp;
            const my = startY + (targetPt.cy - startY) * fp;
            ctx.strokeStyle = '#ff5c39';
            ctx.lineWidth = 10;
            ctx.beginPath();
            ctx.moveTo(startX, startY);
            ctx.lineTo(mx, my);
            ctx.stroke();
            ctx.fillStyle = '#fde047';
            ctx.fillRect(Math.round(mx - 12), Math.round(my - 12), 24, 24);
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(Math.round(mx - 6), Math.round(my - 6), 12, 12);
          } else {
            const ep = (p - impactT) / (1 - impactT);
            ctx.globalAlpha = Math.max(0, 1 - ep);
            const ring = tileSize * (0.4 + ep * 1.45);
            ctx.strokeStyle = '#ff5c39';
            ctx.lineWidth = 6;
            ctx.strokeRect(Math.round(targetPt.cx - ring), Math.round(targetPt.cy - ring), Math.round(ring * 2), Math.round(ring * 2));
            ctx.strokeStyle = '#67d4ff';
            ctx.lineWidth = 3;
            ctx.strokeRect(
              Math.round(targetPt.cx - tileSize * 1.45),
              Math.round(targetPt.cy - tileSize * 1.45),
              Math.round(tileSize * 2.9),
              Math.round(tileSize * 2.9)
            );
          }
          ctx.restore();
        }
      }

      // Re-draw foreground particles on top of board
      sim.particles.draw(ctx);

      ctx.restore();
      rafId = requestAnimationFrame(renderLoop);
    };

    rafId = requestAnimationFrame(renderLoop);

    return () => {
      updateCanvasSizeRef.current = null;
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      canvas.removeEventListener('pointermove', handlePointerMove);
      canvas.removeEventListener('pointerdown', handlePointerDown);
      canvas.removeEventListener('pointerleave', handlePointerLeave);
    };
  }, []);

  return (
    <div
      ref={containerRef}
      className="fixed inset-0 w-full h-full overflow-hidden"
      data-testid="chess-canvas-container"
    >
      <canvas
        ref={canvasRef}
        data-testid="chess-canvas"
        aria-label={`Fantasy Pixel Chessboard. Current turn: ${
          chessState.turn === 'w' ? 'Order of Solaris (White)' : 'Covenant of Umbralis (Black)'
        }. Cursor at ${coordToAlgebraic(cursorSquare)}.`}
        className="block w-full h-full cursor-pointer pixelated touch-none"
      />
    </div>
  );
};
