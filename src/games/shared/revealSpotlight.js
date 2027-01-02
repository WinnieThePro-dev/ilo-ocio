// Shared spotlight reveal timeline for Shape & Angle games (used by server.js + React)

export const SPOTLIGHT_THIRD_MS = 1750;
export const SPOTLIGHT_SECOND_MS = 1750;
export const SPOTLIGHT_MINI_DRUM_MS = 1200;
export const SPOTLIGHT_FIRST_MS = 2700;

/**
 * Builds sequential spotlight stages from `roundResults` (sorted rank 1..N).
 * Flow: #3 (1.75s, no drumroll) -> #2 (1.75s) -> mini-drumroll (1.2s) -> #1 (2.7s) -> overview.
 */
export function buildSpotlightTimeline(roundResults = [], startMs = Date.now()) {
  const stages = [];
  let t = startMs;
  const list = Array.isArray(roundResults) ? roundResults : [];

  if (list.length >= 3) {
    stages.push({
      type: 'spotlight',
      rank: 3,
      item: list[2],
      startAt: t,
      endAt: t + SPOTLIGHT_THIRD_MS,
    });
    t += SPOTLIGHT_THIRD_MS;
  }

  if (list.length >= 2) {
    stages.push({
      type: 'spotlight',
      rank: 2,
      item: list[1],
      startAt: t,
      endAt: t + SPOTLIGHT_SECOND_MS,
    });
    t += SPOTLIGHT_SECOND_MS;
  }

  if (list.length >= 1) {
    stages.push({
      type: 'miniDrumroll',
      rank: 1,
      item: list[0],
      startAt: t,
      endAt: t + SPOTLIGHT_MINI_DRUM_MS,
    });
    t += SPOTLIGHT_MINI_DRUM_MS;

    stages.push({
      type: 'spotlight',
      rank: 1,
      item: list[0],
      startAt: t,
      endAt: t + SPOTLIGHT_FIRST_MS,
    });
    t += SPOTLIGHT_FIRST_MS;
  }

  const overviewStage = {
    type: 'overview',
    rank: null,
    item: null,
    startAt: t,
    endAt: Infinity,
  };
  stages.push(overviewStage);

  return {
    stages,
    overviewAt: t,
  };
}

export function getSpotlightStage(timeline, nowMs, skipped = false) {
  const stages = timeline?.stages || [];
  if (stages.length === 0) {
    return { type: 'overview', rank: null, item: null, startAt: nowMs, endAt: Infinity };
  }
  const overview = stages[stages.length - 1];
  if (skipped || nowMs >= timeline.overviewAt) {
    return overview;
  }
  for (let i = 0; i < stages.length; i++) {
    const s = stages[i];
    if (nowMs >= s.startAt && nowMs < s.endAt) {
      return s;
    }
  }
  if (nowMs < stages[0].startAt) {
    return stages[0];
  }
  return overview;
}
