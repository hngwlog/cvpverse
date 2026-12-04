import { describe, expect, it } from 'vitest';
import {
  ITEM_CATALOG,
  createDefaultPlayerState,
  grantInventoryItem,
  recordRoomVisit,
  sanitizeChatInput,
} from './playerState';

describe('player inventory, progress, and safe chat helpers', () => {
  it('starts with default starter items and grants badges without duplication', () => {
    let state = createDefaultPlayerState();
    expect(state.items).toContain('item-student-card');
    expect(state.items).toContain('item-water-bottle');
    expect(Object.keys(ITEM_CATALOG).length).toBeGreaterThanOrEqual(9);

    const first = grantInventoryItem(state, 'item-parking-card');
    expect(first.added).toBe(true);
    expect(first.state.items).toContain('item-parking-card');
    expect(first.state.points).toBe(15);

    const dup = grantInventoryItem(first.state, 'item-parking-card');
    expect(dup.added).toBe(false);
    expect(dup.state.points).toBe(15);

    state = recordRoomVisit(first.state, 'room-garage');
    expect(state.visitedRooms).toContain('room-garage');
    expect(state.points).toBe(20);
    expect(recordRoomVisit(state, 'room-garage').points).toBe(20);
  });

  it('sanitizes chat input by stripping angle brackets, collapsing whitespace, and capping length', () => {
    expect(sanitizeChatInput('  Chào   <b>CVP</b>!  ')).toBe('Chào bCVP/b!');
    expect(sanitizeChatInput('a'.repeat(200))).toHaveLength(140);
  });
});
