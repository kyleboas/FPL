import test from "node:test";
import assert from "node:assert/strict";

import {
  calculateFixtureFeatures,
  fixtureFeatureValues,
  scorePlayer,
  teamStrengthRelative,
} from "../autoresearch-fpl/strategy.mjs";

function granularTeams() {
  return new Map([
    [1, {
      id: 1,
      strength_attack_home: 1400,
      strength_attack_away: 800,
      strength_defence_home: 1200,
      strength_defence_away: 700,
      strength_overall_home: 4,
      strength_overall_away: 4,
    }],
    [2, {
      id: 2,
      strength_attack_home: 1300,
      strength_attack_away: 600,
      strength_defence_home: 1100,
      strength_defence_away: 900,
      strength_overall_home: 3,
      strength_overall_away: 3,
    }],
  ]);
}

test("uses nonzero venue-specific granular strengths", () => {
  const teams = granularTeams();

  assert.equal(teamStrengthRelative(1, "attack", true, teams), 1400 / 1350);
  assert.equal(teamStrengthRelative(2, "defence", false, teams), 900 / 800);
  const home = fixtureFeatureValues({ opponentTeam: 2, isHome: true }, 1, teams);
  const away = fixtureFeatureValues({ opponentTeam: 2, isHome: false }, 1, teams);

  assert.notEqual(home.attackingFixturePotential, away.attackingFixturePotential);
  assert.equal(home.homeAdvantage, 1);
  assert.equal(away.homeAdvantage, 0);
});

test("falls back to venue-specific overall strength when granular fields are zero", () => {
  const teams = new Map([
    [1, {
      id: 1,
      strength_attack_home: 0,
      strength_defence_home: 0,
      strength_overall_home: 5,
      strength_overall_away: 5,
    }],
    [2, {
      id: 2,
      strength_attack_away: 0,
      strength_defence_away: 0,
      strength_overall_home: 1,
      strength_overall_away: 1,
    }],
  ]);

  assert.equal(teamStrengthRelative(1, "attack", true, teams), 5 / 3);
  assert.equal(teamStrengthRelative(2, "defence", false, teams), 1 / 3);
  const features = fixtureFeatureValues({ opponentTeam: 2, isHome: true }, 1, teams);
  assert.ok(features.attackingFixturePotential > 0.5);
  assert.ok(features.cleanSheetPotential > 0.5);
  assert.equal(features.attackingFixturePotential, features.cleanSheetPotential);
  assert.ok(Object.values(features).every((value) => Number.isFinite(value)));
});

test("normalizes mixed granular and overall strength sources to one index scale", () => {
  const teams = new Map([
    [1, { id: 1, strength_attack_home: 1400, strength_overall_home: 4 }],
    [2, { id: 2, strength_attack_home: 0, strength_overall_home: 1 }],
    [3, { id: 3, strength_attack_home: 1000, strength_overall_home: 5 }],
  ]);

  assert.equal(teamStrengthRelative(1, "attack", true, teams), 1400 / 1200);
  assert.equal(teamStrengthRelative(2, "attack", true, teams), 1 / (10 / 3));
});

test("reads the opponent at the venue where the opponent will play", () => {
  const teams = new Map([
    [1, { id: 1, strength_attack_home: 1200, strength_attack_away: 1200 }],
    [2, {
      id: 2,
      strength_defence_home: 1400,
      strength_defence_away: 600,
    }],
    [3, {
      id: 3,
      strength_defence_home: 1000,
      strength_defence_away: 1000,
    }],
  ]);

  const home = fixtureFeatureValues({ opponentTeam: 2, isHome: true }, 1, teams);
  const away = fixtureFeatureValues({ opponentTeam: 2, isHome: false }, 1, teams);
  assert.ok(home.attackingFixturePotential > away.attackingFixturePotential);
});

test("averages all fixture proxies for a double gameweek", () => {
  const teams = granularTeams();
  const fixtures = [
    { opponentTeam: 2, isHome: true },
    { opponentTeam: 2, isHome: false },
  ];
  const first = fixtureFeatureValues(fixtures[0], 1, teams);
  const second = fixtureFeatureValues(fixtures[1], 1, teams);
  const average = calculateFixtureFeatures(fixtures, 1, teams);

  assert.equal(
    average.attackingFixturePotential,
    (first.attackingFixturePotential + second.attackingFixturePotential) / 2,
  );
  assert.equal(average.homeAdvantage, 0.5);
  assert.deepEqual(calculateFixtureFeatures([], 1, teams), {
    attackingFixturePotential: 0,
    cleanSheetPotential: 0,
    homeAdvantage: 0,
  });
  assert.deepEqual(fixtureFeatureValues({ isHome: false }, 999, new Map()), {
    attackingFixturePotential: 0.5,
    cleanSheetPotential: 0.5,
    homeAdvantage: 0,
  });
});

test("same-FDR fixtures still produce different player scores", () => {
  const teams = new Map([
    [1, { id: 1, strength_attack_home: 1400, strength_defence_home: 1200 }],
    [2, { id: 2, strength_attack_away: 800, strength_defence_away: 800 }],
    [3, { id: 3, strength_attack_home: 800, strength_defence_home: 800 }],
    [4, { id: 4, strength_attack_away: 1400, strength_defence_away: 1400 }],
  ]);
  const playerMetaById = new Map([
    [101, { id: 101, team: 1, element_type: 3, minutes: 1000, status: "a", chance_of_playing_next_round: 100 }],
    [102, { id: 102, team: 3, element_type: 3, minutes: 1000, status: "a", chance_of_playing_next_round: 100 }],
  ]);
  const historyRows = [{ minutes: 90, event_points: 5 }];
  const weights = {
    minimumRecentMinutes: 0,
    minimumChanceOfPlaying: 0,
    minimumSeasonMinutes: 0,
    common: { fixtureEase: 1 },
    byPosition: { MID: { attackingFixturePotential: 2 } },
  };
  const fixturesByTeamAndGw = new Map([
    [10, new Map([
      [1, [{ opponentTeam: 2, isHome: true, difficulty: 2 }]],
      [3, [{ opponentTeam: 4, isHome: true, difficulty: 2 }]],
    ])],
  ]);

  const strongFixture = scorePlayer({
    player: playerMetaById.get(101), playerMetaById, historyRows, weights,
    targetGw: 10, fixturesByTeamAndGw, teamsById: teams,
  });
  const weakFixture = scorePlayer({
    player: playerMetaById.get(102), playerMetaById, historyRows, weights,
    targetGw: 10, fixturesByTeamAndGw, teamsById: teams,
  });

  assert.equal(strongFixture.contributions.find((item) => item.name === "fixtureEase").rawValue, 0.8);
  assert.equal(weakFixture.contributions.find((item) => item.name === "fixtureEase").rawValue, 0.8);
  assert.ok(strongFixture.score > weakFixture.score);
  assert.ok(strongFixture.fixtureFeatures.attackingFixturePotential > weakFixture.fixtureFeatures.attackingFixturePotential);
});
