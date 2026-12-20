export const LUDO_FINISH = 56;

export type LudoCell = [number, number];

const QUADRANT: LudoCell[] = [
  [6, 1], [6, 2], [6, 3], [6, 4], [6, 5],
  [5, 6], [4, 6], [3, 6], [2, 6], [1, 6],
  [0, 6], [0, 7], [0, 8],
];

function buildTrack(): LudoCell[] {
  const track: LudoCell[] = [];
  let q = QUADRANT;
  for (let i = 0; i < 4; i++) {
    track.push(...q);
    q = q.map(([r, c]) => [c, 14 - r]);
  }
  return track;
}

export const LUDO_TRACK: LudoCell[] = buildTrack();

export function isLudoSafe(trackIndex: number): boolean {
  return trackIndex % 13 === 0 || trackIndex % 13 === 8;
}

export interface LudoState {
  withFriend: boolean;
  tokens: [number[], number[]];
  current: 0 | 1;
  die: number;
  mustMove: boolean;
  winner: number | null;
  blocked: boolean;
}

export function createLudoState(withFriend: boolean): LudoState {
  return {
    withFriend,
    tokens: [
      [-1, -1, -1, -1],
      [-1, -1, -1, -1],
    ],
    current: 0,
    die: 0,
    mustMove: false,
    winner: null,
    blocked: false,
  };
}

export function isLudoComputerTurn(state: LudoState): boolean {
  return !state.withFriend && state.current === 1 && state.winner === null;
}

export function sharedLudoPosition(player: 0 | 1, progress: number): number | null {
  if (progress >= 0 && progress < 51) {
    return (player * 26 + progress) % 52;
  }
  return null;
}

export function ludoCell(state: LudoState, player: 0 | 1, tokenIndex: number): LudoCell {
  const progress = state.tokens[player][tokenIndex];
  if (progress < 0) {
    const offset = player === 0 ? 0 : 9;
    return [Math.floor(tokenIndex / 2) * 2 + 1 + offset, (tokenIndex % 2) * 2 + 1 + offset];
  }
  const shared = sharedLudoPosition(player, progress);
  if (shared !== null) {
    return LUDO_TRACK[shared];
  }
  const lane = progress + 1 - 51;
  return [7, player === 0 ? lane : 14 - lane];
}

export function ludoPositionsToMove(state: LudoState): number[] {
  if (!state.mustMove) return [];
  const res: number[] = [];
  state.tokens[state.current].forEach((pos, idx) => {
    if (pos === -1) {
      if (state.die === 6) res.push(idx);
    } else if (pos < LUDO_FINISH && pos + state.die <= LUDO_FINISH) {
      res.push(idx);
    }
  });
  return res;
}

function advance(state: LudoState): LudoState {
  return {
    ...state,
    mustMove: false,
    current: state.die === 6 ? state.current : state.current === 0 ? 1 : 0,
  };
}

export function rollLudo(state: LudoState, forcedDie?: number): LudoState {
  if (state.winner !== null || state.mustMove) return state;
  const die = forcedDie ?? Math.floor(Math.random() * 6) + 1;
  const rolled: LudoState = { ...state, die, mustMove: true, blocked: false };
  const movable = ludoPositionsToMove(rolled);
  if (movable.length === 0) {
    return advance({ ...rolled, blocked: true });
  }
  return rolled;
}

export function moveLudoToken(state: LudoState, tokenIndex: number): LudoState {
  if (state.winner !== null || !ludoPositionsToMove(state).includes(tokenIndex)) return state;
  const tokens: [number[], number[]] = [[...state.tokens[0]], [...state.tokens[1]]];
  const start = tokens[state.current][tokenIndex];
  const nextPos = start === -1 ? 0 : start + state.die;
  tokens[state.current][tokenIndex] = nextPos;

  const shared = sharedLudoPosition(state.current, nextPos);
  const opponent: 0 | 1 = state.current === 0 ? 1 : 0;
  if (shared !== null && !isLudoSafe(shared)) {
    for (let i = 0; i < tokens[opponent].length; i++) {
      if (sharedLudoPosition(opponent, tokens[opponent][i]) === shared) {
        tokens[opponent][i] = -1;
      }
    }
  }

  const allFinished = tokens[state.current].every((p) => p === LUDO_FINISH);
  if (allFinished) {
    return {
      ...state,
      tokens,
      winner: state.current,
      mustMove: false,
      blocked: false,
    };
  }
  return advance({ ...state, tokens, blocked: false });
}

export function playLudoComputer(state: LudoState): LudoState {
  if (!isLudoComputerTurn(state)) return state;
  if (!state.mustMove) {
    return rollLudo(state);
  }
  const movable = ludoPositionsToMove(state);
  if (movable.length === 0) return state;

  let bestIdx = movable[0];
  let bestScore = -1;

  for (const idx of movable) {
    const start = state.tokens[state.current][idx];
    const nextPos = start === -1 ? 0 : start + state.die;
    const shared = sharedLudoPosition(state.current, nextPos);
    let score = start === -1 ? 65 : nextPos;
    if (nextPos === LUDO_FINISH) {
      score = 100;
    } else if (shared !== null && !isLudoSafe(shared)) {
      const canCapture = state.tokens[0].some((p) => sharedLudoPosition(0, p) === shared);
      if (canCapture) score = 95;
    }
    if (score > bestScore) {
      bestScore = score;
      bestIdx = idx;
    }
  }
  return moveLudoToken(state, bestIdx);
}
