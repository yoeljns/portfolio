import type { VixTermStructure } from "@/lib/types"

export function computeVixStructure(values: {
  vix9d?: number
  vix?: number
  vix3m?: number
}): VixTermStructure {
  const { vix9d, vix, vix3m } = values
  const ratio9dSpot = vix9d != null && vix ? round2(vix9d / vix) : undefined
  const ratioSpot3m = vix != null && vix3m ? round2(vix / vix3m) : undefined

  let state: VixTermStructure["state"] = "unknown"
  if (ratio9dSpot != null && ratioSpot3m != null) {
    if (ratio9dSpot < 1 && ratioSpot3m < 1) state = "contango"
    else if (ratio9dSpot > 1 && ratioSpot3m > 1) state = "backwardation"
    else state = "mixed"
  }
  return {
    vix9d: round2(vix9d),
    vix: round2(vix),
    vix3m: round2(vix3m),
    ratio9dSpot,
    ratioSpot3m,
    state,
  }
}

function round2(n: number | undefined): number | undefined {
  return n == null ? undefined : Math.round(n * 100) / 100
}
