import type { HealthStatusResponse } from '@estudent/contracts';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:4000/api/v1';

/** Fetches public API liveness status for the foundation landing page. */
export async function fetchApiLiveness(): Promise<HealthStatusResponse> {
  const response = await fetch(`${API_BASE_URL}/health/live`, {
    method: 'GET',
    cache: 'no-store',
  });

  if (!response.ok) {
    throw new Error(`API health probe failed with status ${String(response.status)}`);
  }

  return (await response.json()) as HealthStatusResponse;
}
