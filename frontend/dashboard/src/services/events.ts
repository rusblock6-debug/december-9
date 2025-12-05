export type DashboardEvent =
  | { type: 'object.created'; objectId: string; parentId?: string | null }
  | { type: 'object.updated'; objectId: string; changes: Record<string, unknown> }
  | { type: 'object.progress_updated'; objectId: string; completionPercentage: number }
  | { type: 'object.deleted'; objectId: string };

export function createDashboardEventSource(token?: string): EventSource {
  const params = new URLSearchParams();
  if (token) {
    params.append('token', token);
  }
  const url = `/api/events/subscribe?${params.toString()}`;
  return new EventSource(url, { withCredentials: Boolean(token) });
}

export function parseEvent(data: string): DashboardEvent | null {
  try {
    return JSON.parse(data) as DashboardEvent;
  } catch (error) {
    console.warn('Failed to parse event payload', error);
    return null;
  }
}

