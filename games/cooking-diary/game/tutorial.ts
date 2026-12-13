import { AD, TIMING } from './config';
import { demandFor, isWaiting } from './customers';
import { hasFreeSlot } from './kitchen';
import { applianceCenter, slotCenter } from './layout';

import type { GameState } from './types';
import type { Point } from '../../../runtime/types';

/** Which line of copy a hint shows (`hint.<kind>` in translations). */
export type HintKind = 'cook' | 'serve' | 'burnt';

export type Hint = { kind: HintKind; at: Point };

/** The most useful tap right now: throw away a burnt dish, serve a wanted one, or cook one. */
export const bestMove = (
  state: GameState,
):
  | { kind: 'burnt' | 'serve'; station: number; slot: number }
  | { kind: 'cook'; station: number }
  | null => {
  for (const [stationIndex, station] of state.stations.entries()) {
    const burnt = station.slots.findIndex((slot) => slot.status === 'burnt');
    if (burnt >= 0)
      return { kind: 'burnt', station: stationIndex, slot: burnt };
  }
  for (const [stationIndex, station] of state.stations.entries()) {
    if (demandFor(state, station.dish) === 0) continue;
    const ready = station.slots.findIndex((slot) => slot.status === 'ready');
    if (ready >= 0)
      return { kind: 'serve', station: stationIndex, slot: ready };
  }
  for (const [stationIndex, station] of state.stations.entries()) {
    const inProgress = station.slots.filter(
      (slot) => slot.status === 'cooking' || slot.status === 'ready',
    ).length;
    if (demandFor(state, station.dish) > inProgress && hasFreeSlot(station)) {
      return { kind: 'cook', station: stationIndex };
    }
  }
  return null;
};

const JUICE_STATION = 0;

/**
 * The playable-ad hand: scripted for the first juice (cook, then serve), then shown again after a
 * few idle seconds on whatever `bestMove` picks.
 */
export const currentHint = (state: GameState): Hint | null => {
  if (state.phase !== 'playing') return null;
  const hasCustomer = state.customers.some(isWaiting);
  if (state.tutorial === 'cook' && hasCustomer) {
    return { kind: 'cook', at: applianceCenter(JUICE_STATION) };
  }
  if (state.tutorial === 'serve' && hasCustomer) {
    return { kind: 'serve', at: slotCenter(JUICE_STATION, 0) };
  }
  const hintAfter = state.options.isAd
    ? AD.idleHintSeconds
    : TIMING.idleHintSeconds;
  if (state.tutorial !== 'free' || state.idleTime < hintAfter) {
    return null;
  }
  const move = bestMove(state);
  if (!move) return null;
  return move.kind === 'cook'
    ? { kind: 'cook', at: applianceCenter(move.station) }
    : { kind: move.kind, at: slotCenter(move.station, move.slot) };
};
