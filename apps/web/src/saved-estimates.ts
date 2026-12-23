import type { ProcessEstimateResponse } from './api';

export interface SavedEstimateSummary {
  id: string;
  access_role: 'owner' | 'member';
  title: string;
  visibility: 'private' | 'team';
  team_id: string | null;
  source_id: string;
  source_version: string;
  methodology_version: string;
  created_at: string;
  updated_at: string;
}

export interface SavedEstimate extends SavedEstimateSummary {
  result: ProcessEstimateResponse;
}

export interface CreateSavedEstimate {
  title: string;
  visibility?: 'private' | 'team';
  team_id?: string | null;
  result: ProcessEstimateResponse;
}

export interface TeamSummary {
  id: string;
  name: string;
  role: 'owner' | 'member';
  created_at: string;
}

export interface TeamInvitation {
  id: string;
  team_id: string;
  email: string;
  claim_token: string;
  expires_at: string;
}

async function requestSaved<T>(path: string, idToken: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(path, {
    ...init,
    headers: {
      Authorization: `Bearer ${idToken}`,
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      ...init.headers,
    },
  });
  if (!response.ok) {
    const payload = (await response.json().catch(() => null)) as { detail?: string } | null;
    throw new Error(payload?.detail || `Saved estimates request failed (${response.status}).`);
  }
  return (await response.json()) as T;
}

export function listSavedEstimates(idToken: string): Promise<SavedEstimateSummary[]> {
  return requestSaved('/api/v1/estimates', idToken);
}

export function getSavedEstimate(id: string, idToken: string): Promise<SavedEstimate> {
  return requestSaved(`/api/v1/estimates/${encodeURIComponent(id)}`, idToken);
}

export function createSavedEstimate(
  estimate: CreateSavedEstimate,
  idToken: string,
  idempotencyKey: string,
): Promise<SavedEstimate> {
  return requestSaved('/api/v1/estimates', idToken, {
    method: 'POST',
    headers: { 'Idempotency-Key': idempotencyKey },
    body: JSON.stringify(estimate),
  });
}

export function deleteSavedEstimate(id: string, idToken: string): Promise<{ status: 'ok' }> {
  return requestSaved(`/api/v1/estimates/${encodeURIComponent(id)}`, idToken, { method: 'DELETE' });
}

export function listTeams(idToken: string): Promise<TeamSummary[]> {
  return requestSaved('/api/v1/teams', idToken);
}

export function createTeam(name: string, idToken: string): Promise<TeamSummary> {
  return requestSaved('/api/v1/teams', idToken, { method: 'POST', body: JSON.stringify({ name }) });
}

export function inviteTeamMember(teamId: string, email: string, idToken: string): Promise<TeamInvitation> {
  return requestSaved(`/api/v1/teams/${encodeURIComponent(teamId)}/invitations`, idToken, {
    method: 'POST',
    body: JSON.stringify({ email }),
  });
}

export function acceptTeamInvitation(claimToken: string, idToken: string): Promise<TeamSummary> {
  return requestSaved('/api/v1/team-invitations/accept', idToken, {
    method: 'POST',
    body: JSON.stringify({ claim_token: claimToken }),
  });
}
