export const BUCKETS = ['0-5', '6-10', '11+'];

export function bucketForRuns(runs) {
  if (runs <= 5) return '0-5';
  if (runs <= 10) return '6-10';
  return '11+';
}

/** 10 points for the right bucket, 3 for the neighbouring bucket, otherwise 0. */
export function scorePrediction(predictedBucket, actualBucket) {
  const d = Math.abs(BUCKETS.indexOf(predictedBucket) - BUCKETS.indexOf(actualBucket));
  if (d === 0) return 10;
  if (d === 1) return 3;
  return 0;
}

/** Competition ranking: equal points share a rank. */
export function rankRows(rows) {
  let rank = 0;
  let prev = null;
  return rows.map((r, i) => {
    if (prev === null || r.points !== prev) rank = i + 1;
    prev = r.points;
    return { rank, ...r };
  });
}
