import { useEffect, useId, useState } from 'react';
import {
  canCurrentPlay,
  createDominoState,
  drawDomino,
  endsForTile,
  isDominoComputerTurn,
  passDomino,
  playDomino,
  playDominoComputer,
  revealDominoHand,
  tilePips,
  type DominoEnd,
  type DominoState,
  type DominoTile,
} from '../games/domino';

import {
  ConfettiOverlay,
  playTap,
  playTileClack,
  playWinFanfare,
  playWobble,
  triggerHaptic,
  useSoundMute,
} from '../utils/gameJuice';

// Exact colors from recovered DominoTileView.java
const DOMINO_EDGE = '#63401D';
const DOMINO_GRAD_0 = '#FFE4A6';
const DOMINO_GRAD_1 = '#D6A557';
const DOMINO_GRAD_2 = '#EAC687';
const DOMINO_DIVIDER = '#8E5D31';
const DOMINO_PIP = '#271809';

// Normalized pip coordinates (0..1 inside each half)
const PIP_COORDS: Record<number, [number, number][]> = {
  0: [],
  1: [[0.5, 0.5]],
  2: [[0.25, 0.25], [0.75, 0.75]],
  3: [[0.25, 0.25], [0.5, 0.5], [0.75, 0.75]],
  4: [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]],
  5: [[0.25, 0.25], [0.75, 0.25], [0.5, 0.5], [0.25, 0.75], [0.75, 0.75]],
  6: [[0.25, 0.22], [0.75, 0.22], [0.25, 0.5], [0.75, 0.5], [0.25, 0.78], [0.75, 0.78]],
};

function DominoSvg({
  tile,
  orientation,
  playable,
  selected,
  onClick,
}: {
  tile: DominoTile;
  orientation: 'horizontal' | 'vertical';
  playable?: boolean;
  selected?: boolean;
  onClick?: () => void;
}) {
  const gradId = useId();
  const vertical = orientation === 'vertical';
  const w = vertical ? 54 : 78;
  const h = vertical ? 104 : 40;
  const corner = Math.min(w, h) * 0.18;
  const r = Math.min(w, h) * 0.08;

  const renderPips = (val: number, ox: number, oy: number, bw: number, bh: number) =>
    (PIP_COORDS[val] ?? []).map(([px, py], i) => (
      <circle
        key={`${ox}-${oy}-${i}`}
        cx={ox + px * bw}
        cy={oy + py * bh}
        r={r}
        fill={DOMINO_PIP}
      />
    ));

  return (
    <button
      type="button"
      onClick={onClick}
      className={`domino-svg-btn ${playable ? 'playable' : ''} ${selected ? 'selected' : ''}`}
      aria-label={`${tile.left}-${tile.right}`}
      disabled={onClick === undefined}
    >
      <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} style={{ display: 'block' }}>
        <defs>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={DOMINO_GRAD_0} />
            <stop offset="50%" stopColor={DOMINO_GRAD_1} />
            <stop offset="100%" stopColor={DOMINO_GRAD_2} />
          </linearGradient>
        </defs>
        {/* Bevel base */}
        <rect x="0" y="0" width={w} height={h} rx={corner} fill={DOMINO_EDGE} />
        {/* Brass face gradient */}
        <rect x="1" y="1" width={w - 2} height={h - 5} rx={corner} fill={`url(#${gradId})`} />
        {/* Divider & pips */}
        {vertical ? (
          <>
            <line
              x1={w * 0.11}
              y1={h / 2}
              x2={w * 0.89}
              y2={h / 2}
              stroke={DOMINO_DIVIDER}
              strokeWidth={w * 0.032}
            />
            {renderPips(tile.left, 0, 0, w, h / 2 - 1)}
            {renderPips(tile.right, 0, h / 2 - 1, w, h / 2 - 2)}
          </>
        ) : (
          <>
            <line
              x1={w / 2}
              y1={h * 0.13}
              x2={w / 2}
              y2={h * 0.87}
              stroke={DOMINO_DIVIDER}
              strokeWidth={h * 0.032}
            />
            {renderPips(tile.left, 0, 0, w / 2, h - 3)}
            {renderPips(tile.right, w / 2, 0, w / 2, h - 3)}
          </>
        )}
      </svg>
    </button>
  );
}

interface Props {
  withFriend: boolean;
  onBack: () => void;
}

export function DominoGame({ withFriend, onBack }: Props) {
  const [state, setState] = useState<DominoState>(() => createDominoState(withFriend));
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const [wobble, setWobble] = useState(false);
  const [muted, toggleMute] = useSoundMute();

  useEffect(() => {
    if (state.winner !== null && state.winner >= 0) {
      playWinFanfare();
      triggerHaptic('heavy');
    }
  }, [state.winner]);

  useEffect(() => {
    if (!isDominoComputerTurn(state)) return;
    const timer = setTimeout(() => {
      setState((prev) => {
        const next = playDominoComputer(prev);
        if (next.chain.length > prev.chain.length) playTileClack();
        return next;
      });
      setSelectedIdx(null);
    }, 650);
    return () => clearTimeout(timer);
  }, [state]);

  const hand = state.hands[state.current];
  const playable = !state.concealed && state.winner === null && !isDominoComputerTurn(state);
  const currentCanPlay = canCurrentPlay(state);
  const selectedTile = selectedIdx !== null ? hand[selectedIdx] : null;
  const selectedEnds: DominoEnd[] = selectedTile ? endsForTile(state, selectedTile) : [];

  const handleTileClick = (idx: number) => {
    if (!playable) return;
    const tile = hand[idx];
    const ends = endsForTile(state, tile);
    if (ends.length === 0) {
      playWobble();
      setWobble(true);
      setTimeout(() => setWobble(false), 340);
      return;
    }
    if (ends.length === 1) {
      playTileClack();
      triggerHaptic('medium');
      setState((prev) => playDomino(prev, idx, ends[0]));
      setSelectedIdx(null);
    } else {
      playTap();
      triggerHaptic('light');
      setSelectedIdx(idx === selectedIdx ? null : idx);
    }
  };

  const handleEndPlay = (end: DominoEnd) => {
    if (selectedIdx === null) return;
    playTileClack();
    triggerHaptic('medium');
    setState((prev) => playDomino(prev, selectedIdx, end));
    setSelectedIdx(null);
  };

  const reset = () => {
    setState(createDominoState(withFriend));
    setSelectedIdx(null);
  };

  const statusText = () => {
    if (state.winner === -1) return 'تعادل! نفس عدد النقاط';
    if (state.winner === 0) return 'فاز اللاعب الأول!';
    if (state.winner === 1) return withFriend ? 'فاز اللاعب الثاني!' : 'فاز الكمبيوتر!';
    if (state.concealed) return `دور اللاعب ${state.current + 1} — اضغط لإظهار القطع`;
    if (isDominoComputerTurn(state)) return 'دور الكمبيوتر...';
    return `دور ${state.current === 0 ? 'اللاعب الأول' : 'اللاعب الثاني'}`;
  };

  return (
    <div className="game-panel">
      <ConfettiOverlay active={state.winner !== null && state.winner >= 0} />

      <div className="game-header">
        <div className="game-title-group">
          <button type="button" className="btn btn-surface" onClick={onBack}>رجوع</button>
          <h2>دومينو</h2>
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
        <span>السحب المتبقي: <strong>{state.stock.length}</strong></span>
        <span>قطع اللاعب 1: <strong>{state.hands[0].length}</strong> ({state.hands[0].reduce((s, t) => s + tilePips(t), 0)} نقطة)</span>
        <span>قطع {withFriend ? 'اللاعب 2' : 'الكمبيوتر'}: <strong>{state.hands[1].length}</strong></span>
      </div>

      <div className={`domino-chain ${wobble ? 'domino-wobble' : ''}`}>
        {state.chain.length === 0 ? (
          <span className="hint-text">اضغط على أي قطعة من يدك لبدء السلسلة</span>
        ) : (
          state.chain.map((tile, i) => (
            <div key={`chain-${i}-${tile.left}-${tile.right}`} className="domino-chain-tile">
              <DominoSvg tile={tile} orientation="horizontal" />
            </div>
          ))
        )}
      </div>

      {selectedIdx !== null && selectedEnds.length === 2 && (
        <div style={{ display: 'flex', justifyContent: 'center', gap: 10 }}>
          <button type="button" className="btn btn-gold" onClick={() => handleEndPlay('RIGHT')}>
            العب يمين ({state.chain[state.chain.length - 1]?.right})
          </button>
          <button type="button" className="btn btn-gold" onClick={() => handleEndPlay('LEFT')}>
            العب يسار ({state.chain[0]?.left})
          </button>
        </div>
      )}

      {state.concealed ? (
        <div className="domino-hand">
          <button type="button" className="btn btn-gold" onClick={() => setState((s) => revealDominoHand(s))}>
            إظهار قطع اللاعب {state.current + 1}
          </button>
        </div>
      ) : (
        <div className="domino-hand">
          {hand.map((tile, idx) => {
            const isPlayable = playable && endsForTile(state, tile).length > 0;
            return (
              <div
                key={`${state.current}-${idx}-${tile.left}-${tile.right}`}
                className="domino-hand-flip"
                style={{ animationDelay: `${Math.min(idx, 10) * 45}ms` }}
              >
                <DominoSvg
                  tile={tile}
                  orientation="vertical"
                  playable={isPlayable}
                  selected={selectedIdx === idx}
                  onClick={() => handleTileClick(idx)}
                />
              </div>
            );
          })}
        </div>
      )}

      {playable && !currentCanPlay && (
        <div style={{ display: 'flex', justifyContent: 'center', gap: 10 }}>
          {state.stock.length > 0 ? (
            <button
              type="button"
              className="btn btn-gold"
              onClick={() => {
                playTap();
                triggerHaptic('light');
                setState((s) => drawDomino(s));
              }}
            >
              اسحب قطعة ({state.stock.length})
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-outline-gold"
              onClick={() => {
                playWobble();
                setWobble(true);
                setTimeout(() => setWobble(false), 340);
                setState((s) => passDomino(s));
              }}
            >
              تمرير الدور
            </button>
          )}
        </div>
      )}
    </div>
  );
}
