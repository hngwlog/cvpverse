import { describe, expect, it } from 'vitest';
import {
  SPORT_ACTIVITIES,
  evaluateBadmintonHit,
  evaluateBasketballShot,
  evaluateFootballShot,
  evaluateSwimmingResult,
  findNearestSportActivity,
  getSportsActivitiesForMap,
} from './sportsGames';

describe('playable CVP sports mini-games', () => {
  it('registers playable activities across campus, sports hall, and indoor pool', () => {
    expect(SPORT_ACTIVITIES.length).toBeGreaterThanOrEqual(5);
    expect(getSportsActivitiesForMap('campus-cvp').map(a => a.sport)).toEqual(['football', 'basketball']);
    expect(getSportsActivitiesForMap('room-sports-hall').map(a => a.sport)).toEqual(['basketball', 'badminton']);
    expect(getSportsActivitiesForMap('room-pool').map(a => a.sport)).toEqual(['swimming']);

    expect(findNearestSportActivity({ x: 1664, y: 832 }, 'campus-cvp')?.sport).toBe('football');
    expect(findNearestSportActivity({ x: 100, y: 100 }, 'campus-cvp')).toBeNull();
  });

  it('evaluates football, basketball, badminton, and swimming scoring accurately', () => {
    expect(evaluateFootballShot(50, 50).goals).toBe(0); // saved by keeper
    expect(evaluateFootballShot(16, 65).goals).toBe(2); // top corner
    expect(evaluateFootballShot(40, 75).goals).toBe(1); // regular goal
    expect(evaluateFootballShot(2, 50).goals).toBe(0); // wide

    expect(evaluateBasketballShot(50).points).toBe(3); // swish
    expect(evaluateBasketballShot(62).points).toBe(2); // backboard
    expect(evaluateBasketballShot(10).points).toBe(0); // miss

    expect(evaluateBadmintonHit(80)).toEqual(expect.objectContaining({ hit: true, perfect: true }));
    expect(evaluateBadmintonHit(68)).toEqual(expect.objectContaining({ hit: true, perfect: false }));
    expect(evaluateBadmintonHit(30)).toEqual(expect.objectContaining({ hit: false }));

    const firstPlace = evaluateSwimmingResult(1, 8.2);
    const fourthPlace = evaluateSwimmingResult(4, 12.0);
    expect(firstPlace.score).toBeGreaterThan(fourthPlace.score);
    expect(firstPlace.feedback).toContain('HẠNG 1');
  });
});
