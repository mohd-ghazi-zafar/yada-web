import { useEffect, useMemo, useRef, useState } from 'react';
import {
  createLudoState,
  isLudoComputerTurn,
  isLudoSafe,
  LUDO_FINISH,
  LUDO_TRACK,
  ludoCell,
  ludoPositionsToMove,
  moveLudoToken,
  playLudoComputer,
  rollLudo,
  sharedLudoPosition,
  type LudoState,
} from '../games/ludo';
import {
  ConfettiOverlay,
  playCapture,
  playDiceRoll,
  playHop,
  playSafe,
  playWinFanfare,
  triggerHaptic,
  useSoundMute,
} from '../utils/gameJuice';

// Exact colors from recovered LudoField.java & BoardViewsKt.java
const HOME = ['#65491F', '#512927', '#134838', '#20364A'];
const PATH_TINT = ['#BE914B', '#8A4947', '#409579', '#466784'];
const YARD_INNER = ['#151815', '#151516', '#151815', '#151516'];
const TRACK_PLAIN = '#DBCAAC';
const SAFE_8 = '#AA9979';
const SAFE_DOT_START = '#FFE4A1';
const SAFE_DOT_8 = '#5C4730';
const TOKEN_GOLD = '#EDBF67';
const TOKEN_GREEN = '#70C3A1';
const TOKEN_RIM = '#16100A';
const TOKEN_INNER = '#614520';
const TOKEN_TEXT = '#282016';

const YARD_CORNERS: [number, number][] = [
  [0, 0],
  [0, 9],
  [9, 9],
  [9, 0],
];

const WEDGES: [number, number][][] = [
  [[6, 6], [6, 9], [7.5, 7.5]],
  [[9, 6], [6, 6], [7.5, 7.5]],
  [[9, 9], [9, 6], [7.5, 7.5]],
  [[6, 9], [9, 9], [7.5, 7.5]],
];

// Pip indices in a 3x3 grid (0..8) for each face
const CUBE_PIPS: Record<number, number[]> = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

// Target Euler rotation so face `v` faces the camera
const FACE_ROT: Record<number, [number, number]> = {
  1: [0, 0],
  2: [0, 180],
  3: [0, -90],
  4: [0, 90],
  5: [-90, 0],
  6: [90, 0],
};

function DiceCube({ value, rollTick }: { value: number; rollTick: number }) {
  const [rot, setRot] = useState<[number, number]>([0, 0]);
  const [rolling, setRolling] = useState(false);

  useEffect(() => {
    if (value <= 0) return;
    const [tx, ty] = FACE_ROT[value] ?? [0, 0];
    setRolling(true);
    setRot(([px, py]) => [px + 360 + (tx - (px % 360)), py + 360 + (ty - (py % 360))]);
    const t = setTimeout(() => setRolling(false), 430);
    return () => clearTimeout(t);
  }, [value, rollTick]);

  return (
    <div className="dice-scene" aria-label={value > 0 ? `Die ${value}` : 'Die'}>
      <div
        className={`dice-cube ${rolling ? 'rolling' : ''}`}
        style={{ transform: `rotateX(${rot[0]}deg) rotateY(${rot[1]}deg)` }}
      >
        {[1, 2, 3, 4, 5, 6].map((f) => (
          <div key={f} className={`dice-face face-${f}`}>
            {Array.from({ length: 9 }, (_, i) => (
              <span key={i} className={CUBE_PIPS[f].includes(i) ? 'dice-pip' : undefined} />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

function progressToCell(player: 0 | 1, tokenIndex: number, progress: number): [number, number] {
  if (progress < 0) {
    const offset = player === 0 ? 0 : 9;
    return [Math.floor(tokenIndex / 2) * 2 + 1 + offset, (tokenIndex % 2) * 2 + 1 + offset];
  }
  const shared = sharedLudoPosition(player, progress);
  if (shared !== null) return LUDO_TRACK[shared];
  const lane = progress + 1 - 51;
  return [7, player === 0 ? lane : 14 - lane];
}

interface Props {
  withFriend: boolean;
  onBack: () => void;
}

export function LudoGame({ withFriend, onBack }: Props) {
  const [state, setState] = useState<LudoState>(() => createLudoState(withFriend));
  const [visualTokens, setVisualTokens] = useState<[number[], number[]]>(() => state.tokens);
  const [rollTick, setRollTick] = useState(0);
  const [isAnimating, setIsAnimating] = useState(false);
  const [shakeBoard, setShakeBoard] = useState(false);
  const [ripple, setRipple] = useState<{ row: number; col: number; id: number } | null>(null);
  const [muted, toggleMute] = useSoundMute();
  const prevStateRef = useRef<LudoState>(state);
  const animTimersRef = useRef<number[]>([]);

  const clearAnimTimers = () => {
    animTimersRef.current.forEach((id) => window.clearTimeout(id));
    animTimersRef.current = [];
  };

  useEffect(() => () => clearAnimTimers(), []);

  // Animate step-by-step cell hopping, capture shake, safe-cell ripple, and win fanfare
  useEffect(() => {
    const prev = prevStateRef.current;
    prevStateRef.current = state;

    if (state.winner !== null && prev.winner === null) {
      playWinFanfare();
      triggerHaptic('heavy');
    }

    // Detect if a single token moved forward
    let movedPlayer: (0 | 1) | null = null;
    let movedIdx = -1;
    let fromPos = -1;
    let toPos = -1;
    let captured = false;

    for (const p of [0, 1] as const) {
      for (let i = 0; i < 4; i++) {
        const a = prev.tokens[p][i];
        const b = state.tokens[p][i];
        if (b > a) {
          movedPlayer = p;
          movedIdx = i;
          fromPos = a;
          toPos = b;
        } else if (a >= 0 && b === -1) {
          captured = true;
        }
      }
    }

    if (movedPlayer === null || movedIdx < 0) {
      setVisualTokens(state.tokens);
      return;
    }

    clearAnimTimers();
    const steps: number[] = [];
    if (fromPos === -1) {
      steps.push(0);
    } else {
      for (let pos = fromPos + 1; pos <= toPos; pos++) steps.push(pos);
    }

    setIsAnimating(true);
    steps.forEach((pos, idx) => {
      const id = window.setTimeout(() => {
        setVisualTokens((curr) => {
          const next: [number[], number[]] = [[...curr[0]], [...curr[1]]];
          next[movedPlayer!][movedIdx] = pos;
          return next;
        });
        playHop(idx);
        triggerHaptic('light');

        if (idx === steps.length - 1) {
          setVisualTokens(state.tokens);
          setIsAnimating(false);
          if (captured) {
            playCapture();
            triggerHaptic('heavy');
            setShakeBoard(true);
            window.setTimeout(() => setShakeBoard(false), 240);
          } else {
            const shared = sharedLudoPosition(movedPlayer!, toPos);
            if (shared !== null && isLudoSafe(shared)) {
              const [rr, cc] = LUDO_TRACK[shared];
              playSafe();
              setRipple({ row: rr, col: cc, id: Date.now() });
              window.setTimeout(() => setRipple(null), 600);
            }
          }
        }
      }, idx * 95);
      animTimersRef.current.push(id);
    });
  }, [state]);

  // Computer turn
  useEffect(() => {
    if (!isLudoComputerTurn(state) || isAnimating) return;
    const timer = window.setTimeout(() => {
      setState((prev) => {
        const next = playLudoComputer(prev);
        if (next.die !== prev.die || next.mustMove !== prev.mustMove) {
          setRollTick((t) => t + 1);
          playDiceRoll();
        }
        return next;
      });
    }, 650);
    return () => window.clearTimeout(timer);
  }, [state, isAnimating]);

  const movable = ludoPositionsToMove(state);
  const humanTurn = state.winner === null && !isLudoComputerTurn(state) && !isAnimating;

  const finished0 = state.tokens[0].filter((p) => p === LUDO_FINISH).length;
  const finished1 = state.tokens[1].filter((p) => p === LUDO_FINISH).length;

  const statusText = () => {
    if (state.winner === 0) return 'فاز اللاعب الأول (الذهبي)!';
    if (state.winner === 1) return withFriend ? 'فاز اللاعب الثاني (الأخضر)!' : 'فاز الكمبيوتر!';
    if (isLudoComputerTurn(state)) return 'دور الكمبيوتر...';
    if (state.mustMove) return `اختر قطعة لتحريكها (${state.die})`;
    return `دور ${state.current === 0 ? 'الذهبي' : 'الأخضر'} — ارمِ النرد`;
  };

  // Stable token items keyed by (player, idx) for smooth CSS transform transitions
  const tokenItems = useMemo(() => {
    const list: {
      player: 0 | 1;
      idx: number;
      row: number;
      col: number;
      x: number;
      y: number;
      scale: number;
      cellKey: string;
    }[] = [];

    ([0, 1] as const).forEach((player) => {
      visualTokens[player].forEach((progress, idx) => {
        const [row, col] = progressToCell(player, idx, progress);
        list.push({
          player,
          idx,
          row,
          col,
          x: col + 0.5,
          y: row + 0.5,
          scale: 1,
          cellKey: `${row},${col}`,
        });
      });
    });

    const groups = new Map<string, typeof list>();
    list.forEach((t) => {
      const g = groups.get(t.cellKey) ?? [];
      g.push(t);
      groups.set(t.cellKey, g);
    });

    groups.forEach((g) => {
      if (g.length < 2) return;
      g.forEach((t, i) => {
        const angle = (i / g.length) * Math.PI * 2;
        const radius = g.length === 2 ? 0.2 : 0.24;
        t.x += Math.cos(angle) * radius;
        t.y += Math.sin(angle) * radius;
        t.scale = g.length === 2 ? 0.72 : 0.62;
      });
    });

    return list;
  }, [visualTokens]);

  const handleRoll = () => {
    if (!humanTurn || state.mustMove) return;
    playDiceRoll();
    triggerHaptic('medium');
    setRollTick((t) => t + 1);
    setState((s) => rollLudo(s));
  };

  const reset = () => {
    clearAnimTimers();
    const fresh = createLudoState(withFriend);
    setIsAnimating(false);
    setShakeBoard(false);
    setRipple(null);
    setState(fresh);
    setVisualTokens(fresh.tokens);
  };

  // Fallback helper reference (keeps import used cleanly)
  void ludoCell;

  return (
    <div className="game-panel">
      <ConfettiOverlay active={state.winner !== null} />

      <div className="game-header">
        <div className="game-title-group">
          <button type="button" className="btn btn-surface" onClick={onBack}>رجوع</button>
          <h2>لودو</h2>
          <span className={`status-pill ${state.winner !== null ? 'green' : ''}`}>{statusText()}</span>
        </div>
        <div className="game-actions">
          <button type="button" className="mute-btn" onClick={toggleMute} title={muted ? 'تشغيل الصوت' : 'كتم الصوت'}>
            {muted ? '🔇' : '🔊'}
          </button>
          <button type="button" className="btn btn-outline-gold" onClick={reset}>لعبة جديدة</button>
        </div>
      </div>

      <div className="domino-meta">
        <span>الذهبي وصل: <strong>{finished0}/4</strong></span>
        <span>{withFriend ? 'الأخضر' : 'الكمبيوتر'} وصل: <strong>{finished1}/4</strong></span>
        {state.blocked && <span>لا توجد حركة متاحة — تم تمرير الدور</span>}
      </div>

      <div className="ludo-layout">
        <svg
          viewBox="0 0 15 15"
          className={`ludo-svg-board ${shakeBoard ? 'board-shake' : ''}`}
          role="img"
          aria-label="Ludo board"
        >
          <rect x="0" y="0" width="15" height="15" rx="0.55" fill="#1E1812" />

          {YARD_CORNERS.map(([row, col], idx) => (
            <g key={`yard-${idx}`}>
              <rect x={col + 0.05} y={row + 0.05} width="5.9" height="5.9" rx="0.32" fill={HOME[idx]} />
              <rect x={col + 0.65} y={row + 0.65} width="4.7" height="4.7" rx="0.26" fill={YARD_INNER[idx]} />
              {[1.5, 3.5].map((dr) =>
                [1.5, 3.5].map((dc) => (
                  <circle key={`sock-${idx}-${dr}-${dc}`} cx={col + dc} cy={row + dr} r="0.41" fill={PATH_TINT[idx]} />
                ))
              )}
            </g>
          ))}

          {LUDO_TRACK.map(([row, col], i) => {
            const mod = i % 13;
            const fill = mod === 0 ? PATH_TINT[Math.floor(i / 13)] : mod === 8 ? SAFE_8 : TRACK_PLAIN;
            return (
              <g key={`track-${i}`}>
                <rect x={col + 0.024} y={row + 0.024} width="0.952" height="0.952" fill={fill} />
                {isLudoSafe(i) && (
                  <circle cx={col + 0.5} cy={row + 0.5} r="0.1" fill={mod === 0 ? SAFE_DOT_START : SAFE_DOT_8} />
                )}
              </g>
            );
          })}

          {[1, 2, 3, 4, 5].map((i) => (
            <g key={`lane-${i}`}>
              <rect x={i + 0.024} y={7 + 0.024} width="0.952" height="0.952" fill={PATH_TINT[0]} />
              <rect x={7 + 0.024} y={i + 0.024} width="0.952" height="0.952" fill={PATH_TINT[1]} />
              <rect x={14 - i + 0.024} y={7 + 0.024} width="0.952" height="0.952" fill={PATH_TINT[2]} />
              <rect x={7 + 0.024} y={14 - i + 0.024} width="0.952" height="0.952" fill={PATH_TINT[3]} />
            </g>
          ))}

          {WEDGES.map((pts, idx) => (
            <polygon key={`wedge-${idx}`} points={pts.map(([x, y]) => `${x},${y}`).join(' ')} fill={PATH_TINT[idx]} />
          ))}

          {ripple && (
            <circle
              key={ripple.id}
              cx={ripple.col + 0.5}
              cy={ripple.row + 0.5}
              r="0.2"
              fill="none"
              stroke="#FFE4A1"
              className="safe-ripple"
            />
          )}

          {tokenItems.map((t) => {
            const isMovable = humanTurn && t.player === state.current && movable.includes(t.idx);
            const inCenter = t.row >= 6 && t.row < 9 && t.col >= 6 && t.col < 9;
            const size = inCenter ? 0.32 : 0.36;
            const tint = t.player === 0 ? TOKEN_GOLD : TOKEN_GREEN;

            return (
              <g
                key={`tok-${t.player}-${t.idx}`}
                className="ludo-token-smooth"
                onClick={() => isMovable && setState((s) => moveLudoToken(s, t.idx))}
                style={{
                  transform: `translate(${t.x}px, ${t.y}px) scale(${t.scale})`,
                  cursor: isMovable ? 'pointer' : 'default',
                }}
              >
                {isMovable && (
                  <circle cx={0} cy={0} r={size + 0.12} fill="#FFFFFF" className="svg-token-pulse" />
                )}
                <circle cx={0} cy={0} r={size + 0.045} fill={TOKEN_RIM} />
                <circle cx={0} cy={0} r={size} fill={tint} />
                <circle cx={0} cy={0} r={size - 0.08} fill="none" stroke={TOKEN_INNER} strokeWidth="0.045" />
                <text
                  x={0}
                  y={0}
                  fill={TOKEN_TEXT}
                  fontSize={0.4}
                  fontWeight="700"
                  textAnchor="middle"
                  dominantBaseline="central"
                  style={{ pointerEvents: 'none', userSelect: 'none' }}
                >
                  {t.idx + 1}
                </text>
              </g>
            );
          })}
        </svg>

        <div className="ludo-controls">
          <DiceCube value={state.die} rollTick={rollTick} />
          <button
            type="button"
            className="btn btn-gold"
            disabled={!humanTurn || state.mustMove}
            onClick={handleRoll}
          >
            ارمِ النرد
          </button>
        </div>
        <p className="hint-text">تحتاج رقم 6 لإخراج قطعة، أو للحصول على دور إضافي. المربعات الملوّنة ذات النقطة آمنة.</p>
      </div>
    </div>
  );
}
