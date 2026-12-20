export type DominoEnd = 'LEFT' | 'RIGHT';

export interface DominoTile {
  left: number;
  right: number;
}

export function tilePips(tile: DominoTile): number {
  return tile.left + tile.right;
}

export function reverseTile(tile: DominoTile): DominoTile {
  return { left: tile.right, right: tile.left };
}

export function tileKey(tile: DominoTile): string {
  return `${Math.min(tile.left, tile.right)}-${Math.max(tile.left, tile.right)}`;
}

export interface DominoState {
  withFriend: boolean;
  hands: [DominoTile[], DominoTile[]];
  stock: DominoTile[];
  chain: DominoTile[];
  current: 0 | 1;
  /** null = active, 0 = player 1 wins, 1 = player 2/computer wins, -1 = draw */
  winner: number | null;
  concealed: boolean;
  lastEnd: DominoEnd;
  passes: number;
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function createDominoState(withFriend: boolean): DominoState {
  const deck: DominoTile[] = [];
  for (let i = 0; i <= 6; i++) {
    for (let j = i; j <= 6; j++) {
      deck.push({ left: i, right: j });
    }
  }
  const shuffled = shuffle(deck);
  return {
    withFriend,
    hands: [shuffled.slice(0, 7), shuffled.slice(7, 14)],
    stock: shuffled.slice(14),
    chain: [],
    current: 0,
    winner: null,
    concealed: false,
    lastEnd: 'RIGHT',
    passes: 0,
  };
}

export function isDominoComputerTurn(state: DominoState): boolean {
  return !state.withFriend && state.current === 1 && state.winner === null;
}

export function endsForTile(state: DominoState, tile: DominoTile): DominoEnd[] {
  if (state.chain.length === 0) return ['RIGHT'];
  const ends: DominoEnd[] = [];
  const leftVal = state.chain[0].left;
  const rightVal = state.chain[state.chain.length - 1].right;
  if (tile.left === leftVal || tile.right === leftVal) {
    ends.push('LEFT');
  }
  if (tile.left === rightVal || tile.right === rightVal) {
    ends.push('RIGHT');
  }
  return ends;
}

export function canCurrentPlay(state: DominoState): boolean {
  return state.hands[state.current].some((t) => endsForTile(state, t).length > 0);
}

function advance(state: DominoState): DominoState {
  const nextCurrent: 0 | 1 = state.current === 0 ? 1 : 0;
  return {
    ...state,
    current: nextCurrent,
    concealed: state.withFriend,
  };
}

export function playDomino(state: DominoState, tileIndex: number, end: DominoEnd): DominoState {
  if (state.winner !== null || state.concealed) return state;
  const hand = state.hands[state.current];
  const tile = hand[tileIndex];
  if (!tile || !endsForTile(state, tile).includes(end)) return state;

  const chain = [...state.chain];
  if (chain.length === 0) {
    chain.push(tile);
  } else if (end === 'LEFT') {
    const firstLeft = chain[0].left;
    chain.unshift(tile.right === firstLeft ? tile : reverseTile(tile));
  } else {
    const lastRight = chain[chain.length - 1].right;
    chain.push(tile.left === lastRight ? tile : reverseTile(tile));
  }

  const nextHand = hand.filter((_, idx) => idx !== tileIndex);
  const hands: [DominoTile[], DominoTile[]] = [
    state.current === 0 ? nextHand : [...state.hands[0]],
    state.current === 1 ? nextHand : [...state.hands[1]],
  ];

  const base: DominoState = {
    ...state,
    hands,
    chain,
    lastEnd: end,
    passes: 0,
  };

  if (nextHand.length === 0) {
    return { ...base, winner: state.current };
  }
  return advance(base);
}

export function drawDomino(state: DominoState): DominoState {
  if (state.winner !== null || state.concealed || state.stock.length === 0 || canCurrentPlay(state)) {
    return state;
  }
  const stock = [...state.stock];
  const drawn = stock.pop()!;
  const hands: [DominoTile[], DominoTile[]] = [
    state.current === 0 ? [...state.hands[0], drawn] : [...state.hands[0]],
    state.current === 1 ? [...state.hands[1], drawn] : [...state.hands[1]],
  ];
  return { ...state, hands, stock };
}

export function passDomino(state: DominoState): DominoState {
  if (state.winner !== null || state.concealed || state.stock.length > 0 || canCurrentPlay(state)) {
    return state;
  }
  const passes = state.passes + 1;
  if (passes < 2) {
    return advance({ ...state, passes });
  }
  const pips0 = state.hands[0].reduce((sum, t) => sum + tilePips(t), 0);
  const pips1 = state.hands[1].reduce((sum, t) => sum + tilePips(t), 0);
  const diff = pips0 - pips1;
  const winner = diff < 0 ? 0 : diff > 0 ? 1 : -1;
  return { ...state, passes, winner };
}

export function revealDominoHand(state: DominoState): DominoState {
  return { ...state, concealed: false };
}

export function playDominoComputer(state: DominoState): DominoState {
  if (!isDominoComputerTurn(state)) return state;
  let next = state;
  while (next.stock.length > 0 && !canCurrentPlay(next)) {
    next = drawDomino(next);
  }
  const hand = next.hands[next.current];
  let bestIdx = -1;
  let bestPips = -1;
  let bestEnd: DominoEnd = 'RIGHT';
  for (let i = 0; i < hand.length; i++) {
    const ends = endsForTile(next, hand[i]);
    if (ends.length > 0) {
      const pips = tilePips(hand[i]);
      if (pips > bestPips) {
        bestPips = pips;
        bestIdx = i;
        bestEnd = ends[0];
      }
    }
  }
  if (bestIdx === -1) {
    return passDomino(next);
  }
  return playDomino(next, bestIdx, bestEnd);
}
