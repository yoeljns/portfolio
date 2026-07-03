export type Result<T> =
  | { ok: true; data: T; asOf: string }
  | { ok: false; error: string }

export function ok<T>(data: T): Result<T> {
  return { ok: true, data, asOf: new Date().toISOString() }
}

export function fail<T>(error: unknown): Result<T> {
  return { ok: false, error: error instanceof Error ? error.message : String(error) }
}

/** Wrap an async fetcher so it never throws. */
export async function safe<T>(fn: () => Promise<T>): Promise<Result<T>> {
  try {
    return ok(await fn())
  } catch (e) {
    return fail<T>(e)
  }
}
