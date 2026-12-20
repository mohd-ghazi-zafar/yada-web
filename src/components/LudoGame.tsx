import { useEffect, useState } from 'react';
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
  type LudoState,
} from '../games/ludo';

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

const DIE_COORDS: Record<number, [number, number][]> = {
  1: [[50, 50]],
  2: [[28, 28], [72, 72]],
  3: [[28, 28], [50, 50], [72, 72]],
  4: [[28, 28], [72, 28], [28, 72], [72, 72]],
  5: [[28, 28], [72, 28], [50, 50], [28, 72], [72, 72]],
  6: [[28, 24], [72, 24], [28, 50], [72, 50], [28, 76], [72, 76]],
};

function DieSvg({ value }: { value: number }) {
  const pips = DIE_COORDS[value] ?? [];
  return (
    <svg
      width="60"
      height="60"
      viewBox="0 0 100 100"
      className="die-svg"
      aria-label={value > 0 ? `Die ${value}` : 'Die'}
    >
      <rect
        x="4"
        y="4"
        width="92"
        height="92"
        rx="20"
        fill="#1E1812"
        stroke="#785632"
        strokeWidth="4"
      />
      {pips.map(([cx, cy], idx) => (
        <circle key={idx} cx={cx} cy={cy} r="9" fill="#FFDC93" />
      ))}
    </svg>
  );
}

interface Props {
  withFriend: boolean;
  onBack: () => void;
}

export function LudoGame({ withFriend, onBack }: Props) {
  const [state, setState] = useState<LudoState>(() => createLudoState(withFriend));

  useEffect(() => {
    if (!isLudoComputerTurn(state)) return;
    const timer = setTimeout(() => {
      setState((prev) => playLudoComputer(prev));
    }, 650);
    return () => clearTimeout(timer);
  }, [state]);

  const movable = ludoPositionsToMove(state);
  const humanTurn = state.winner === null && !isLudoComputerTurn(state);

  const finished0 = state.tokens[0].filter((p) => p === LUDO_FINISH).length;
  const finished1 = state.tokens[1].filter((p) => p === LUDO_FINISH).length;

  const statusText = () => {
    if (state.winner === 0) return 'فاز اللاعب الأول (الذهبي)!';
    if (state.winner === 1) return withFriend ? 'فاز اللاعب الثاني (الأخضر)!' : 'فاز الكمبيوتر!';
    if (isLudoComputerTurn(state)) return 'دور الكمبيوتر...';
    if (state.mustMove) return `اختر قطعة لتحريكها (${state.die})`;
    return `دور ${state.current === 0 ? 'الذهبي' : 'الأخضر'} — ارمِ النرد`;
  };

  // Group tokens by (player, cell) matching LudoField.java
  const stackedGroups: {
    player: 0 | 1;
    row: number;
    col: number;
    pieces: number[];
    sharedCell: boolean;
    hasMovable: boolean;
    movableIdx: number;
  }[] = [];

  ([0, 1] as const).forEach((player) => {
    const byKey = new Map<string, { row: number; col: number; pieces: number[] }>();
    state.tokens[player].forEach((_, idx) => {
      const [row, col] = ludoCell(state, player, idx);
      const key = `${row},${col}`;
      const existing = byKey.get(key);
      if (existing) {
        existing.pieces.push(idx);
      } else {
        byKey.set(key, { row, col, pieces: [idx] });
      }
    });

    byKey.forEach(({ row, col, pieces }) => {
      const opponent: 0 | 1 = player === 0 ? 1 : 0;
      const sharedCell = state.tokens[opponent].some((_, oIdx) => {
        const [or, oc] = ludoCell(state, opponent, oIdx);
        return or === row && oc === col;
      });
      const movableIdx =
        humanTurn && player === state.current
          ? pieces.find((idx) => movable.includes(idx)) ?? -1
          : -1;
      stackedGroups.push({
        player,
        row,
        col,
        pieces,
        sharedCell,
        hasMovable: movableIdx !== -1,
        movableIdx,
      });
    });
  });

  const reset = () => setState(createLudoState(withFriend));

  return (
    <div className="game-panel">
      <div className="game-header">
        <div className="game-title-group">
          <button type="button" className="btn btn-surface" onClick={onBack}>رجوع</button>
          <h2>لودو</h2>
          <span className={`status-pill ${state.winner !== null ? 'green' : ''}`}>{statusText()}</span>
        </div>
        <div className="game-actions">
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
          className="ludo-svg-board"
          role="img"
          aria-label="Ludo board"
        >
          {/* Rounded board background */}
          <rect x="0" y="0" width="15" height="15" rx="0.55" fill="#1E1812" />

          {/* 4 corner home yards */}
          {YARD_CORNERS.map(([row, col], idx) => (
            <g key={`yard-${idx}`}>
              <rect
                x={col + 0.05}
                y={row + 0.05}
                width="5.9"
                height="5.9"
                rx="0.32"
                fill={HOME[idx]}
              />
              <rect
                x={col + 0.65}
                y={row + 0.65}
                width="4.7"
                height="4.7"
                rx="0.26"
                fill={YARD_INNER[idx]}
              />
              {[1.5, 3.5].map((dr) =>
                [1.5, 3.5].map((dc) => (
                  <circle
                    key={`sock-${idx}-${dr}-${dc}`}
                    cx={col + dc}
                    cy={row + dr}
                    r="0.41"
                    fill={PATH_TINT[idx]}
                  />
                ))
              )}
            </g>
          ))}

          {/* 52 shared track cells */}
          {LUDO_TRACK.map(([row, col], i) => {
            const mod = i % 13;
            const fill =
              mod === 0 ? PATH_TINT[Math.floor(i / 13)] : mod === 8 ? SAFE_8 : TRACK_PLAIN;
            return (
              <g key={`track-${i}`}>
                <rect
                  x={col + 0.024}
                  y={row + 0.024}
                  width="0.952"
                  height="0.952"
                  fill={fill}
                />
                {isLudoSafe(i) && (
                  <circle
                    cx={col + 0.5}
                    cy={row + 0.5}
                    r="0.1"
                    fill={mod === 0 ? SAFE_DOT_START : SAFE_DOT_8}
                  />
                )}
              </g>
            );
          })}

          {/* 4 colored home lanes */}
          {[1, 2, 3, 4, 5].map((i) => (
            <g key={`lane-${i}`}>
              <rect x={i + 0.024} y={7 + 0.024} width="0.952" height="0.952" fill={PATH_TINT[0]} />
              <rect x={7 + 0.024} y={i + 0.024} width="0.952" height="0.952" fill={PATH_TINT[1]} />
              <rect x={14 - i + 0.024} y={7 + 0.024} width="0.952" height="0.952" fill={PATH_TINT[2]} />
              <rect x={7 + 0.024} y={14 - i + 0.024} width="0.952" height="0.952" fill={PATH_TINT[3]} />
            </g>
          ))}

          {/* 4 center triangle wedges */}
          {WEDGES.map((pts, idx) => (
            <polygon
              key={`wedge-${idx}`}
              points={pts.map(([x, y]) => `${x},${y}`).join(' ')}
              fill={PATH_TINT[idx]}
            />
          ))}

          {/* Tokens matching LudoField.java */}
          {stackedGroups.map((g) => {
            const x = g.col + (g.sharedCell ? (g.player === 0 ? 0.28 : 0.72) : 0.5);
            const y = g.row + 0.5;
            const inCenter = g.row >= 6 && g.row < 9 && g.col >= 6 && g.col < 9;
            const size = g.sharedCell ? 0.2 : inCenter ? 0.32 : 0.36;
            const tint = g.player === 0 ? TOKEN_GOLD : TOKEN_GREEN;
            const label = g.pieces.length > 1 ? String(g.pieces.length) : String(g.pieces[0] + 1);
            const fontSize = g.sharedCell ? 0.24 : 0.4;

            return (
              <g
                key={`tok-${g.player}-${g.row}-${g.col}`}
                onClick={() => g.hasMovable && setState((s) => moveLudoToken(s, g.movableIdx))}
                style={{ cursor: g.hasMovable ? 'pointer' : 'default' }}
              >
                {g.hasMovable && (
                  <circle
                    cx={x}
                    cy={y}
                    r={size + (g.sharedCell ? 0.07 : 0.12)}
                    fill="#FFFFFF"
                    className="svg-token-pulse"
                  />
                )}
                <circle cx={x} cy={y} r={size + 0.045} fill={TOKEN_RIM} />
                <circle cx={x} cy={y} r={size} fill={tint} />
                <circle
                  cx={x}
                  cy={y}
                  r={size - 0.08}
                  fill="none"
                  stroke={TOKEN_INNER}
                  strokeWidth="0.045"
                />
                <text
                  x={x}
                  y={y}
                  fill={TOKEN_TEXT}
                  fontSize={fontSize}
                  fontWeight="700"
                  textAnchor="middle"
                  dominantBaseline="central"
                  style={{ pointerEvents: 'none', userSelect: 'none' }}
                >
                  {label}
                </text>
              </g>
            );
          })}
        </svg>

        <div className="ludo-controls">
          <DieSvg value={state.die} />
          <button
            type="button"
            className="btn btn-gold"
            disabled={!humanTurn || state.mustMove}
            onClick={() => setState((s) => rollLudo(s))}
          >
            ارمِ النرد
          </button>
        </div>
        <p className="hint-text">تحتاج رقم 6 لإخراج قطعة، أو للحصول على دور إضافي. المربعات الملوّنة ذات النقطة آمنة.</p>
      </div>
    </div>
  );
}
