/** The reels' symbols by the backend's board codes; the codes come from the protocol. */
import { CHASE_SLOT_SYMBOLS, type ChaseSlotSymbol } from '@omega/webbridge-protocol';

export type SymbolKind = keyof typeof CHASE_SLOT_SYMBOLS;

// `Object.keys` widens to `string[]`; the table is a const literal, so its keys are exactly the kinds.
const KINDS = Object.keys(CHASE_SLOT_SYMBOLS) as SymbolKind[];

export const SYMBOL_CODES: readonly ChaseSlotSymbol[] = KINDS.map((kind) => CHASE_SLOT_SYMBOLS[kind]);

const KIND_BY_CODE: ReadonlyMap<string, SymbolKind> = new Map(KINDS.map((kind) => [CHASE_SLOT_SYMBOLS[kind], kind]));

/** `null` for a code outside the alphabet: the caller decides how loud to fail. */
export const symbolKindOf = (code: string): SymbolKind | null => KIND_BY_CODE.get(code) ?? null;

/** Fillers for a spinning strip: the paying symbols; the Chef, the Chicken and the egg only land for real. */
export const FILLER_KINDS: readonly SymbolKind[] = KINDS.filter((kind) => kind !== 'chef' && kind !== 'chicken' && kind !== 'goldenEgg');
