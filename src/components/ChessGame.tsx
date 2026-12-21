import { useEffect, useMemo, useRef, useState } from 'react';
import {
  createChessState,
  inCheck,
  isChessComputerTurn,
  legalMoves,
  pieceName,
  playChessComputer,
  playChessMove,
  type ChessMove,
  type ChessState,
} from '../games/chess';

import {
  ConfettiOverlay,
  playCheck,
  playChessCapture,
  playChessMove,
  playTap,
  playWinFanfare,
  triggerHaptic,
  useSoundMute,
} from '../utils/gameJuice';

// Exact colors from recovered ChessField.java & ChessSquare.java
const SQ_SELECTED = '#AF8F49';
const SQ_CHECK = '#AC5953';
const SQ_LAST_LIGHT = '#B7AE73';
const SQ_LAST_DARK = '#6E7045';
const SQ_LIGHT = '#DBC49D';
const SQ_DARK = '#73513D';
const COORD_ON_LIGHT = '#71513D';
const COORD_ON_DARK = '#EAD5AC';
const WHITE_STROKE = '#573D2B';
const BLACK_STROKE = '#E0B78B';
const WHITE_FILL = '#FFE7BD';
const BLACK_FILL = '#2D231D';
const TARGET_DOT = 'rgba(66, 56, 36, 0.53)';
const TARGET_RING = 'rgba(45, 36, 22, 0.67)';

// Exact solid symbols from ChessSquare.java
const SYMBOLS = ['', '♟\uFE0E', '♞', '♝', '♜', '♛', '♚'];
const PROMO_PIECES = [5, 4, 3, 2];

interface Props {
  withFriend: boolean;
  onBack: () => void;
}

interface TrackedPiece {
  id: number;
  piece: number;
  sq: number;
}

function buildInitialPieces(board: number[]): TrackedPiece[] {
  const list: TrackedPiece[] = [];
  let nextId = 1;
  for (let sq = 0; sq < board.length; sq++) {
    if (board[sq] !== 0) list.push({ id: nextId++, piece: board[sq], sq });
  }
  return list;
}

function syncTrackedPieces(
  prev: TrackedPiece[],
  board: number[],
  lastMove: ChessMove | null
): TrackedPiece[] {
  const map = new Map<number, TrackedPiece>();
  prev.forEach((p) => map.set(p.sq, p));

  if (lastMove && map.has(lastMove.from)) {
    const mover = map.get(lastMove.from)!;
    map.delete(lastMove.from);
    // Remove captured piece (normal capture or en passant)
    map.delete(lastMove.to);
    if (Math.abs(mover.piece) === 1 && lastMove.from % 8 !== lastMove.to % 8 && board[lastMove.to] === mover.piece) {
      const epSq = Math.floor(lastMove.from / 8) * 8 + (lastMove.to % 8);
      if (map.get(epSq)?.piece === -mover.piece) map.delete(epSq);
    }
    map.set(lastMove.to, { id: mover.id, piece: board[lastMove.to], sq: lastMove.to });

    // Handle castling rook slide
    if (Math.abs(mover.piece) === 6 && Math.abs(lastMove.to - lastMove.from) === 2) {
      const row = Math.floor(lastMove.from / 8) * 8;
      const isKingSide = lastMove.to > lastMove.from;
      const rookFrom = row + (isKingSide ? 7 : 0);
      const rookTo = row + (isKingSide ? 5 : 3);
      const rook = map.get(rookFrom);
      if (rook) {
        map.delete(rookFrom);
        map.set(rookTo, { ...rook, sq: rookTo });
      }
    }
  }

  // Reconcile any mismatch (e.g., reset)
  const result: TrackedPiece[] = [];
  let maxId = prev.reduce((m, p) => Math.max(m, p.id), 0);
  for (let sq = 0; sq < board.length; sq++) {
    if (board[sq] === 0) continue;
    const existing = map.get(sq);
    if (existing && existing.piece === board[sq]) {
      result.push({ ...existing, sq });
    } else {
      result.push({ id: ++maxId, piece: board[sq], sq });
    }
  }
  return result;
}

export function ChessGame({ withFriend, onBack }: Props) {
  const [state, setState] = useState<ChessState>(() => createChessState(withFriend));
  const [selected, setSelected] = useState<number | null>(null);
  const [pendingPromo, setPendingPromo] = useState<ChessMove[] | null>(null);
  const [capturedGhost, setCapturedGhost] = useState<{ piece: number; sq: number; id: number } | null>(null);
  const [muted, toggleMute] = useSoundMute();
  const piecesRef = useRef<TrackedPiece[]>(buildInitialPieces(state.board));
  const prevBoardRef = useRef<number[]>(state.board);
  const prevOutcomeRef = useRef(state.outcome);

  const trackedPieces = useMemo(() => {
    const next = state.lastMove === null
      ? buildInitialPieces(state.board)
      : syncTrackedPieces(piecesRef.current, state.board, state.lastMove);
    piecesRef.current = next;
    return next;
  }, [state.board, state.lastMove]);

  const checkNow = state.outcome === null && inCheck(state);

  // Audio, haptics, capture ghost vanish, check pulse, and win fanfare
  useEffect(() => {
    const prevBoard = prevBoardRef.current;
    const prevOutcome = prevOutcomeRef.current;
    prevBoardRef.current = state.board;
    prevOutcomeRef.current = state.outcome;

    if (state.outcome !== null && prevOutcome === null) {
      if (state.outcome === 'WHITE' || state.outcome === 'BLACK') {
        playWinFanfare();
        triggerHaptic('heavy');
      }
      return;
    }

    if (!state.lastMove) return;
    const prevPieceCount = prevBoard.filter((p) => p !== 0).length;
    const currPieceCount = state.board.filter((p) => p !== 0).length;
    if (currPieceCount < prevPieceCount) {
      const capPiece = prevBoard[state.lastMove.to] !== 0
        ? prevBoard[state.lastMove.to]
        : -state.board[state.lastMove.to];
      const capSq = prevBoard[state.lastMove.to] !== 0
        ? state.lastMove.to
        : Math.floor(state.lastMove.from / 8) * 8 + (state.lastMove.to % 8);
      setCapturedGhost({ piece: capPiece, sq: capSq, id: Date.now() });
      window.setTimeout(() => setCapturedGhost(null), 200);
      playChessCapture();
      triggerHaptic('medium');
    } else {
      playChessMove();
      triggerHaptic('light');
    }

    if (checkNow) {
      playCheck();
      triggerHaptic('heavy');
    }
  }, [state.board, state.lastMove, state.outcome, checkNow]);

  useEffect(() => {
    if (!isChessComputerTurn(state)) return;
    const timer = setTimeout(() => {
      setState((prev) => playChessComputer(prev));
      setSelected(null);
      setPendingPromo(null);
    }, 450);
    return () => clearTimeout(timer);
  }, [state]);

  const movesForSelected = useMemo(
    () => (selected !== null ? legalMoves(state, selected) : []),
    [state, selected]
  );

  const handleSquareClick = (idx: number) => {
    if (state.outcome !== null || isChessComputerTurn(state)) return;

    if (selected !== null) {
      const matching = movesForSelected.filter((m) => m.to === idx);
      if (matching.length > 0) {
        if (matching.length > 1) {
          setPendingPromo(matching);
        } else {
          setState((prev) => playChessMove(prev, matching[0]));
          setSelected(null);
          setPendingPromo(null);
        }
        return;
      }
    }

    if (state.board[idx] * state.turn > 0) {
      playTap();
      triggerHaptic('light');
      setSelected(idx === selected ? null : idx);
      setPendingPromo(null);
    } else {
      setSelected(null);
      setPendingPromo(null);
    }
  };

  const reset = () => {
    setState(createChessState(withFriend));
    setSelected(null);
    setPendingPromo(null);
  };

  const statusText = () => {
    switch (state.outcome) {
      case 'WHITE': return 'كش مات — فاز الأبيض!';
      case 'BLACK': return 'كش مات — فاز الأسود!';
      case 'STALEMATE': return 'تعادل (خنق الملك)';
      case 'MATERIAL': return 'تعادل (قطع غير كافية)';
      case 'REPETITION': return 'تعادل (تكرار النقلات)';
      case 'FIFTY_MOVES': return 'تعادل (قاعدة 50 نقلة)';
      default:
        if (isChessComputerTurn(state)) return 'دور الكمبيوتر...';
        return `${state.turn === 1 ? 'دور الأبيض' : 'دور الأسود'}${checkNow ? ' — كش!' : ''}`;
    }
  };

  return (
    <div className="game-panel">
      <ConfettiOverlay active={state.outcome === 'WHITE' || state.outcome === 'BLACK'} />

      <div className="game-header">
        <div className="game-title-group">
          <button type="button" className="btn btn-surface" onClick={onBack}>رجوع</button>
          <h2>شطرنج</h2>
          <span className={`status-pill ${state.outcome ? 'green' : checkNow ? 'danger' : ''}`}>
            {statusText()}
          </span>
        </div>
        <div className="game-actions">
          <button type="button" className="mute-btn" onClick={toggleMute} title={muted ? 'تشغيل الصوت' : 'كتم الصوت'}>
            {muted ? '🔇' : '🔊'}
          </button>
          <button type="button" className="btn btn-outline-gold" onClick={reset}>لعبة جديدة</button>
        </div>
      </div>

      <div className="chess-layout">
        {pendingPromo && (
          <div className="promo-bar">
            <span>اختر الترقية:</span>
            {PROMO_PIECES.map((promo) => {
              const mv = pendingPromo.find((m) => m.promotion === promo);
              if (!mv) return null;
              const isWhite = state.turn > 0;
              return (
                <button
                  key={promo}
                  type="button"
                  className="promo-btn"
                  onClick={() => {
                    setState((prev) => playChessMove(prev, mv));
                    setSelected(null);
                    setPendingPromo(null);
                  }}
                >
                  <svg viewBox="0 0 100 100" width="32" height="32">
                    <text
                      x="50"
                      y="54"
                      fontSize="79"
                      fontFamily="serif"
                      textAnchor="middle"
                      dominantBaseline="central"
                      fill={isWhite ? WHITE_FILL : BLACK_FILL}
                      stroke={isWhite ? WHITE_STROKE : BLACK_STROKE}
                      strokeWidth="3.7"
                      strokeLinejoin="round"
                      paintOrder="stroke"
                    >
                      {SYMBOLS[promo]}
                    </text>
                  </svg>
                </button>
              );
            })}
          </div>
        )}

        <svg
          viewBox="0 0 800 800"
          className="chess-svg-board"
          role="img"
          aria-label="Chess board"
        >
          <rect x="0" y="0" width="800" height="800" rx="14" fill="#785632" />
          <g transform="translate(8, 8) scale(0.98)">
            {state.board.map((piece, idx) => {
              const rank = Math.floor(idx / 8);
              const file = idx % 8;
              const x = file * 100;
              const y = rank * 100;
              const isLight = (rank + file) % 2 === 0;
              const isLast = state.lastMove?.from === idx || state.lastMove?.to === idx;
              const isSel = selected === idx;
              const isKingInCheck = Math.abs(piece) === 6 && state.turn * piece > 0 && checkNow;
              const isTarget = movesForSelected.some((m) => m.to === idx);

              let fill = isLight ? SQ_LIGHT : SQ_DARK;
              if (isSel) fill = SQ_SELECTED;
              else if (isKingInCheck) fill = SQ_CHECK;
              else if (isLast) fill = isLight ? SQ_LAST_LIGHT : SQ_LAST_DARK;

              const coordColor = isLight ? COORD_ON_LIGHT : COORD_ON_DARK;
              const canClick =
                state.outcome === null &&
                !isChessComputerTurn(state) &&
                (state.turn * piece > 0 || isTarget);

              return (
                <g
                  key={idx}
                  transform={`translate(${x}, ${y})`}
                  onClick={() => handleSquareClick(idx)}
                  style={{ cursor: canClick ? 'pointer' : 'default' }}
                  aria-label={
                    piece === 0
                      ? `${String.fromCharCode(97 + file)}${8 - rank}`
                      : `${pieceName(piece)} ${String.fromCharCode(97 + file)}${8 - rank}`
                  }
                >
                  <rect x="0" y="0" width="100" height="100" fill={fill} />

                  {file === 0 && (
                    <text
                      x="6"
                      y="20"
                      fontSize="19"
                      fontWeight="700"
                      fill={coordColor}
                      style={{ pointerEvents: 'none', userSelect: 'none' }}
                    >
                      {8 - rank}
                    </text>
                  )}
                  {rank === 7 && (
                    <text
                      x="80"
                      y="93"
                      fontSize="19"
                      fontWeight="700"
                      fill={coordColor}
                      style={{ pointerEvents: 'none', userSelect: 'none' }}
                    >
                      {String.fromCharCode(97 + file)}
                    </text>
                  )}

                  {isTarget &&
                    (piece === 0 ? (
                      <circle cx="50" cy="50" r="13" fill={TARGET_DOT} style={{ pointerEvents: 'none' }} />
                    ) : (
                      <circle
                        cx="50"
                        cy="50"
                        r="44.5"
                        fill="none"
                        stroke={TARGET_RING}
                        strokeWidth="6.7"
                        style={{ pointerEvents: 'none' }}
                      />
                    ))}
                </g>
              );
            })}

            {/* Captured piece shrink/fade ghost */}
            {capturedGhost && (
              <g
                key={`cap-${capturedGhost.id}`}
                transform={`translate(${(capturedGhost.sq % 8) * 100}, ${Math.floor(capturedGhost.sq / 8) * 100})`}
              >
                <text
                  x="50"
                  y="54"
                  fontSize="79"
                  fontFamily="serif"
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill={capturedGhost.piece > 0 ? WHITE_FILL : BLACK_FILL}
                  stroke={capturedGhost.piece > 0 ? WHITE_STROKE : BLACK_STROKE}
                  strokeWidth="3.7"
                  strokeLinejoin="round"
                  paintOrder="stroke"
                  className="chess-captured-fade"
                >
                  {SYMBOLS[Math.abs(capturedGhost.piece)]}
                </text>
              </g>
            )}

            {/* Smooth sliding piece overlay keyed by persistent piece ID */}
            {trackedPieces.map((tp) => {
              const rank = Math.floor(tp.sq / 8);
              const file = tp.sq % 8;
              const isWhitePiece = tp.piece > 0;
              const isCheckedKing = checkNow && Math.abs(tp.piece) === 6 && state.turn * tp.piece > 0;
              return (
                <g
                  key={tp.id}
                  className="chess-piece-smooth"
                  style={{ transform: `translate(${file * 100}px, ${rank * 100}px)` }}
                >
                  <text
                    x="50"
                    y="54"
                    fontSize="79"
                    fontFamily="serif"
                    textAnchor="middle"
                    dominantBaseline="central"
                    fill={isWhitePiece ? WHITE_FILL : BLACK_FILL}
                    stroke={isWhitePiece ? WHITE_STROKE : BLACK_STROKE}
                    strokeWidth="3.7"
                    strokeLinejoin="round"
                    paintOrder="stroke"
                    className={isCheckedKing ? 'king-check-shake' : undefined}
                    style={{ userSelect: 'none' }}
                  >
                    {SYMBOLS[Math.abs(tp.piece)]}
                  </text>
                </g>
              );
            })}
          </g>
        </svg>

        <p className="hint-text">يدعم التبييت، الأخذ بالتجاوز، الترقية، والتعادل بالتكرار أو قاعدة 50 نقلة.</p>
      </div>
    </div>
  );
}
