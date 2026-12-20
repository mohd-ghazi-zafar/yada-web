import { useEffect, useMemo, useState } from 'react';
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

export function ChessGame({ withFriend, onBack }: Props) {
  const [state, setState] = useState<ChessState>(() => createChessState(withFriend));
  const [selected, setSelected] = useState<number | null>(null);
  const [pendingPromo, setPendingPromo] = useState<ChessMove[] | null>(null);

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

  const checkNow = state.outcome === null && inCheck(state);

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
      <div className="game-header">
        <div className="game-title-group">
          <button type="button" className="btn btn-surface" onClick={onBack}>رجوع</button>
          <h2>شطرنج</h2>
          <span className={`status-pill ${state.outcome ? 'green' : checkNow ? 'danger' : ''}`}>
            {statusText()}
          </span>
        </div>
        <div className="game-actions">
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
              const isWhitePiece = piece > 0;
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

                  {piece !== 0 && (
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
                      style={{ pointerEvents: 'none', userSelect: 'none' }}
                    >
                      {SYMBOLS[Math.abs(piece)]}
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
          </g>
        </svg>

        <p className="hint-text">يدعم التبييت، الأخذ بالتجاوز، الترقية، والتعادل بالتكرار أو قاعدة 50 نقلة.</p>
      </div>
    </div>
  );
}
