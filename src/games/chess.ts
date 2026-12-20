export type ChessOutcome =
  | 'WHITE'
  | 'BLACK'
  | 'STALEMATE'
  | 'MATERIAL'
  | 'REPETITION'
  | 'FIFTY_MOVES';

export interface ChessMove {
  from: number;
  to: number;
  promotion: number; // 0 = none, 2=N, 3=B, 4=R, 5=Q
}

export interface ChessState {
  withFriend: boolean;
  board: number[]; // length 64: positive = white (1), negative = black (-1)
  turn: 1 | -1;
  lastMove: ChessMove | null;
  outcome: ChessOutcome | null;
  castles: number; // bitmask 15
  enPassant: number; // -1 if none
  quietMoves: number;
  history: Record<string, number>;
}

const VALUES = [0, 10, 31, 33, 51, 92, 0];
const DIAGONAL: [number, number][] = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
const STRAIGHT: [number, number][] = [[0, -1], [0, 1], [-1, 0], [1, 0]];
const JUMPS: [number, number][] = [
  [-2, -1], [-2, 1], [-1, -2], [-1, 2],
  [1, -2], [1, 2], [2, -1], [2, 1],
];

export function pieceName(piece: number): string {
  switch (Math.abs(piece)) {
    case 1: return 'بيدق';
    case 2: return 'حصان';
    case 3: return 'فيل';
    case 4: return 'رخ';
    case 5: return 'وزير';
    case 6: return 'ملك';
    default: return '';
  }
}

export function pieceGlyph(piece: number): string {
  switch (piece) {
    case 6: return '♔';
    case 5: return '♕';
    case 4: return '♖';
    case 3: return '♗';
    case 2: return '♘';
    case 1: return '♙';
    case -6: return '♚';
    case -5: return '♛';
    case -4: return '♜';
    case -3: return '♝';
    case -2: return '♞';
    case -1: return '♟';
    default: return '';
  }
}

function at(board: number[], r: number, c: number): number {
  if (r < 0 || r >= 8 || c < 0 || c >= 8) return 0;
  return board[r * 8 + c];
}

function isAttacked(board: number[], target: number, by: number): boolean {
  const row = Math.floor(target / 8);
  const col = target % 8;
  if (at(board, row + by, col - 1) === by * 1 || at(board, row + by, col + 1) === by * 1) {
    return true;
  }
  for (const [dr, dc] of JUMPS) {
    if (at(board, row + dr, col + dc) === by * 2) return true;
  }
  for (const [dr, dc] of [...DIAGONAL, ...STRAIGHT]) {
    for (let dist = 1; dist < 8; dist++) {
      const p = at(board, row + dr * dist, col + dc * dist);
      if (p !== 0) {
        if (
          p === by * 5 ||
          p === (dr === 0 || dc === 0 ? 4 : 3) * by ||
          (dist === 1 && p === by * 6)
        ) {
          return true;
        }
        break;
      }
    }
  }
  return false;
}

export function inCheck(state: ChessState, side: 1 | -1 = state.turn): boolean {
  const kingIdx = state.board.indexOf(side * 6);
  if (kingIdx === -1) return false;
  return isAttacked(state.board, kingIdx, -side);
}

function addPawnMove(moves: ChessMove[], from: number, to: number) {
  const row = Math.floor(to / 8);
  if (row === 0 || row === 7) {
    for (const promo of [5, 4, 3, 2]) {
      moves.push({ from, to, promotion: promo });
    }
  } else {
    moves.push({ from, to, promotion: 0 });
  }
}

function boardAfter(state: ChessState, move: ChessMove): number[] {
  const next = [...state.board];
  const piece = next[move.from];
  next[move.from] = 0;
  next[move.to] = move.promotion === 0 ? piece : state.turn * move.promotion;
  if (Math.abs(piece) === 1 && move.to === state.enPassant) {
    next[move.to + state.turn * 8] = 0;
  }
  if (Math.abs(piece) === 6) {
    const diff = move.to - move.from;
    if (diff === -2) {
      next[move.from - 1] = next[move.from - 4];
      next[move.from - 4] = 0;
    } else if (diff === 2) {
      next[move.from + 1] = next[move.from + 3];
      next[move.from + 3] = 0;
    }
  }
  return next;
}

function rawMovesFrom(state: ChessState, from: number): ChessMove[] {
  const piece = Math.abs(state.board[from]);
  const row = Math.floor(from / 8);
  const col = from % 8;
  const moves: ChessMove[] = [];

  if (piece === 1) {
    const nr = row - state.turn;
    if (nr >= 0 && nr < 8) {
      const forward = nr * 8 + col;
      if (state.board[forward] === 0) {
        addPawnMove(moves, from, forward);
        const startRow = state.turn === 1 ? 6 : 1;
        const twoForward = forward - state.turn * 8;
        if (row === startRow && state.board[twoForward] === 0) {
          addPawnMove(moves, from, twoForward);
        }
      }
      for (const nc of [col - 1, col + 1]) {
        if (nc >= 0 && nc < 8) {
          const diag = nr * 8 + nc;
          if (state.board[diag] * state.turn < 0 || diag === state.enPassant) {
            addPawnMove(moves, from, diag);
          }
        }
      }
    }
  } else {
    const dirs =
      piece === 2 ? JUMPS :
      piece === 3 ? DIAGONAL :
      piece === 4 ? STRAIGHT :
      [...DIAGONAL, ...STRAIGHT];
    const limit = piece === 2 || piece === 6 ? 1 : 7;

    for (const [dr, dc] of dirs) {
      for (let step = 1; step <= limit; step++) {
        const nr = row + dr * step;
        const nc = col + dc * step;
        if (nr < 0 || nr >= 8 || nc < 0 || nc >= 8) break;
        const to = nr * 8 + nc;
        if (state.board[to] * state.turn <= 0) {
          moves.push({ from, to, promotion: 0 });
        }
        if (state.board[to] !== 0) break;
      }
    }

    if (piece === 6 && col === 4 && row === (state.turn === 1 ? 7 : 0) && !inCheck(state)) {
      const rights = state.turn === 1 ? state.castles : state.castles >> 2;
      if (
        (rights & 1) !== 0 &&
        state.board[from + 1] === 0 &&
        state.board[from + 2] === 0 &&
        state.board[from + 3] === state.turn * 4 &&
        !isAttacked(state.board, from + 1, -state.turn)
      ) {
        moves.push({ from, to: from + 2, promotion: 0 });
      }
      if (
        (rights & 2) !== 0 &&
        state.board[from - 1] === 0 &&
        state.board[from - 2] === 0 &&
        state.board[from - 3] === 0 &&
        state.board[from - 4] === state.turn * 4 &&
        !isAttacked(state.board, from - 1, -state.turn)
      ) {
        moves.push({ from, to: from - 2, promotion: 0 });
      }
    }
  }

  return moves.filter((m) => Math.abs(state.board[m.to]) !== 6);
}

export function legalMoves(state: ChessState, from: number): ChessMove[] {
  if (state.outcome !== null || state.board[from] * state.turn <= 0) return [];
  return rawMovesFrom(state, from).filter((m) => {
    const after = boardAfter(state, m);
    const kingIdx = after.indexOf(state.turn * 6);
    return !isAttacked(after, kingIdx, -state.turn);
  });
}

function clearRookRight(castles: number, square: number): number {
  switch (square) {
    case 0: return castles & 7;
    case 7: return castles & 11;
    case 56: return castles & 13;
    case 63: return castles & 14;
    default: return castles;
  }
}

function updateCastlingRights(castles: number, move: ChessMove, mover: number, captured: number): number {
  let c = castles;
  if (mover === 6) c &= 12;
  if (mover === -6) c &= 3;
  if (Math.abs(mover) === 4) c = clearRookRight(c, move.from);
  if (Math.abs(captured) === 4) c = clearRookRight(c, move.to);
  return c;
}

function insufficientMaterial(board: number[]): boolean {
  const pieces: number[] = [];
  for (let i = 0; i < 64; i++) {
    if (board[i] !== 0 && Math.abs(board[i]) !== 6) pieces.push(i);
  }
  if (pieces.length === 0) return true;
  if (pieces.length === 1) {
    const p = Math.abs(board[pieces[0]]);
    return p === 2 || p === 3;
  }
  if (pieces.every((idx) => Math.abs(board[idx]) === 3)) {
    const colors = new Set(pieces.map((idx) => ((idx % 8) + Math.floor(idx / 8)) % 2));
    return colors.size === 1;
  }
  return false;
}

function positionKey(state: ChessState): string {
  let availablePassant = false;
  if (state.enPassant >= 0) {
    for (let i = 0; i < 64; i++) {
      if (state.board[i] === state.turn) {
        if (legalMoves(state, i).some((m) => m.to === state.enPassant)) {
          availablePassant = true;
          break;
        }
      }
    }
  }
  return `${state.board.join(',')}/${state.turn}/${state.castles}/${availablePassant ? state.enPassant : '-'}`;
}

export function createChessState(withFriend: boolean): ChessState {
  const board = new Array(64).fill(0);
  const order = [4, 2, 3, 5, 6, 3, 2, 4];
  for (let i = 0; i < 8; i++) {
    board[i] = -order[i];
    board[i + 8] = -1;
    board[i + 48] = 1;
    board[i + 56] = order[i];
  }
  const initial: ChessState = {
    withFriend,
    board,
    turn: 1,
    lastMove: null,
    outcome: null,
    castles: 15,
    enPassant: -1,
    quietMoves: 0,
    history: {},
  };
  initial.history[positionKey(initial)] = 1;
  return initial;
}

export function isChessComputerTurn(state: ChessState): boolean {
  return !state.withFriend && state.turn === -1 && state.outcome === null;
}

export function playChessMove(state: ChessState, move: ChessMove): ChessState {
  const legal = legalMoves(state, move.from);
  if (!legal.some((m) => m.to === move.to && m.promotion === move.promotion)) {
    return state;
  }
  const mover = state.board[move.from];
  const captured = state.board[move.to];
  const nextBoard = boardAfter(state, move);
  const nextCastles = updateCastlingRights(state.castles, move, mover, captured);
  const nextEnPassant =
    Math.abs(mover) === 1 && Math.abs(move.to - move.from) === 16
      ? (move.to + move.from) / 2
      : -1;
  const nextQuiet = Math.abs(mover) === 1 || captured !== 0 ? 0 : state.quietMoves + 1;
  const nextTurn: 1 | -1 = state.turn === 1 ? -1 : 1;

  const nextState: ChessState = {
    ...state,
    board: nextBoard,
    castles: nextCastles,
    enPassant: nextEnPassant,
    quietMoves: nextQuiet,
    turn: nextTurn,
    lastMove: move,
    history: { ...state.history },
    outcome: null,
  };

  const k = positionKey(nextState);
  const reps = (nextState.history[k] ?? 0) + 1;
  nextState.history[k] = reps;

  let anyLegal = false;
  for (let i = 0; i < 64; i++) {
    if (legalMoves(nextState, i).length > 0) {
      anyLegal = true;
      break;
    }
  }

  if (!anyLegal) {
    nextState.outcome = inCheck(nextState)
      ? nextState.turn < 0 ? 'WHITE' : 'BLACK'
      : 'STALEMATE';
  } else if (insufficientMaterial(nextState.board)) {
    nextState.outcome = 'MATERIAL';
  } else if (reps >= 3) {
    nextState.outcome = 'REPETITION';
  } else if (nextState.quietMoves >= 100) {
    nextState.outcome = 'FIFTY_MOVES';
  }

  return nextState;
}

export function playChessComputer(state: ChessState): ChessState {
  if (!isChessComputerTurn(state)) return state;
  const allMoves: ChessMove[] = [];
  for (let i = 0; i < 64; i++) {
    allMoves.push(...legalMoves(state, i));
  }
  if (allMoves.length === 0) return state;

  // Shuffle for variety
  for (let i = allMoves.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [allMoves[i], allMoves[j]] = [allMoves[j], allMoves[i]];
  }

  let best = allMoves[0];
  let bestScore = -Infinity;

  for (const m of allMoves) {
    const after = boardAfter(state, m);
    const capturedVal = Math.abs(state.board[m.to]);
    const promoBonus = m.promotion === 0 ? 0 : VALUES[m.promotion] - VALUES[1];
    const attacked = isAttacked(after, m.to, -state.turn);
    const enemyKing = after.indexOf(-state.turn * 6);
    const givesCheck = isAttacked(after, enemyKing, state.turn);
    const centerBonus = 7 - Math.abs(3 - (m.to % 8)) - Math.abs(3 - Math.floor(m.to / 8));
    const score =
      (VALUES[capturedVal] + promoBonus) * 10 -
      (attacked ? VALUES[Math.abs(after[m.to])] : 0) * 5 +
      centerBonus +
      (givesCheck ? 5 : 0);

    if (score > bestScore) {
      bestScore = score;
      best = m;
    }
  }

  return playChessMove(state, best);
}
