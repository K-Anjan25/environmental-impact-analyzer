import { useEffect, useMemo, useState } from 'react';
import { Alert, Button, CircularProgress } from '@mui/material';
import SiteLayout from './SiteLayout';
import { GoogleAccountControl, useGoogleIdentity } from './auth';
import {
  acceptTeamInvitation,
  createTeam,
  deleteSavedEstimate,
  getSavedEstimate,
  inviteTeamMember,
  listSavedEstimates,
  listTeams,
  type SavedEstimate,
  type SavedEstimateSummary,
  type TeamInvitation,
  type TeamSummary,
} from './saved-estimates';

type EstimateView = 'mine' | 'shared';

function prettyDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.valueOf()) ? 'Date unavailable' : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(date);
}

export default function DashboardPage() {
  const { idToken, configured } = useGoogleIdentity();
  const [view, setView] = useState<EstimateView>('mine');
  const [estimates, setEstimates] = useState<SavedEstimateSummary[]>([]);
  const [opened, setOpened] = useState<string | null>(null);
  const [detail, setDetail] = useState<SavedEstimate | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [teams, setTeams] = useState<TeamSummary[]>([]);
  const [teamName, setTeamName] = useState('');
  const [inviteEmails, setInviteEmails] = useState<Record<string, string>>({});
  const [claimToken, setClaimToken] = useState('');
  const [invitation, setInvitation] = useState<TeamInvitation | null>(null);
  const [teamStatus, setTeamStatus] = useState<string | null>(null);

  useEffect(() => {
    if (!idToken) {
      setEstimates([]);
      setError(null);
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    setError(null);
    listSavedEstimates(idToken)
      .then((rows) => { if (active) setEstimates(rows); })
      .catch((requestError: unknown) => {
        if (active) setError(requestError instanceof Error ? requestError.message : 'Saved estimates could not be loaded.');
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [idToken]);

  useEffect(() => {
    if (!idToken) { setTeams([]); return; }
    let active = true;
    listTeams(idToken).then((rows) => { if (active) setTeams(rows); }).catch((e: unknown) => {
      if (active) setTeamStatus(e instanceof Error ? e.message : 'Teams could not be loaded.');
    });
    return () => { active = false; };
  }, [idToken]);

  const visible = useMemo(
    () => estimates.filter((estimate) => view === 'mine' ? estimate.access_role === 'owner' : estimate.access_role === 'member'),
    [estimates, view],
  );

  const toggleDetails = async (estimate: SavedEstimateSummary) => {
    if (opened === estimate.id) {
      setOpened(null);
      setDetail(null);
      return;
    }
    if (!idToken) return;
    setOpened(estimate.id);
    setLoadingDetail(true);
    setError(null);
    try {
      setDetail(await getSavedEstimate(estimate.id, idToken));
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Estimate details could not be loaded.');
      setDetail(null);
    } finally {
      setLoadingDetail(false);
    }
  };

  const removeEstimate = async (estimate: SavedEstimateSummary) => {
    if (!idToken || estimate.access_role !== 'owner') return;
    if (!window.confirm(`Delete “${estimate.title}”? This saved result cannot be recovered.`)) return;
    try {
      await deleteSavedEstimate(estimate.id, idToken);
      setEstimates((current) => current.filter((item) => item.id !== estimate.id));
      if (opened === estimate.id) {
        setOpened(null);
        setDetail(null);
      }
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'The saved estimate could not be deleted.');
    }
  };

  const statusMessage = !configured
    ? 'Google sign-in is not configured for this deployment.'
    : !idToken
      ? 'Sign in with Google to see saved results. You can still calculate as a guest.'
      : 'Your estimates are loaded from your account. Product and material inputs are not saved.';

  return (
    <SiteLayout current="dashboard">
      <div className="dashboard-preview">
        <header className="dashboard-header">
          <div>
            <h1 className="page-title">Estimates dashboard</h1>
            <p className="page-lede">Review saved results and their source details.</p>
          </div>
        </header>

        <aside className="dashboard-prototype-note" role="note">
          <strong>{configured && idToken ? 'Results-only account history' : 'Account access'}</strong>
          <span>{statusMessage}</span>
          {configured && !idToken && <GoogleAccountControl />}
        </aside>

        {error && <Alert severity="error" role="alert">{error}</Alert>}

        {idToken && (
          <section className="dashboard-teams" aria-labelledby="teams-heading">
            <h2 id="teams-heading">Teams and sharing</h2>
            {teamStatus && <Alert severity="info">{teamStatus}</Alert>}
            <form onSubmit={(event) => {
              event.preventDefault();
              if (!idToken || !teamName.trim()) return;
              void createTeam(teamName.trim(), idToken).then((team) => {
                setTeams((current) => [...current, team]); setTeamName(''); setTeamStatus('Team created.');
              }).catch((e: unknown) => setTeamStatus(e instanceof Error ? e.message : 'Team creation failed.'));
            }}>
              <label htmlFor="new-team-name">Create a team</label>
              <input id="new-team-name" value={teamName} onChange={(event) => setTeamName(event.target.value)} required maxLength={120} />
              <Button type="submit" variant="outlined">Create team</Button>
            </form>
            <form onSubmit={(event) => {
              event.preventDefault();
              if (!idToken || !claimToken.trim()) return;
              void acceptTeamInvitation(claimToken.trim(), idToken).then((team) => {
                setTeams((current) => [...current, team]); setClaimToken(''); setTeamStatus(`Joined ${team.name}.`);
              }).catch((e: unknown) => setTeamStatus(e instanceof Error ? e.message : 'Invitation could not be accepted.'));
            }}>
              <label htmlFor="team-claim-token">Accept an invitation token</label>
              <input id="team-claim-token" value={claimToken} onChange={(event) => setClaimToken(event.target.value)} required />
              <Button type="submit" variant="outlined">Join team</Button>
            </form>
            {teams.map((team) => (
              <div key={team.id} className="dashboard-team-row">
                <h3>{team.name} <small>({team.role})</small></h3>
                {team.role === 'owner' && <form onSubmit={(event) => {
                  event.preventDefault();
                  if (!idToken || !inviteEmails[team.id]) return;
                  void inviteTeamMember(team.id, inviteEmails[team.id], idToken).then((created) => {
                    setInvitation(created); setTeamStatus('Invitation created. Share its one-time claim token securely.');
                  }).catch((e: unknown) => setTeamStatus(e instanceof Error ? e.message : 'Invitation could not be created.'));
                }}>
                  <label htmlFor={`invite-${team.id}`}>Invite by verified Google email</label>
                  <input id={`invite-${team.id}`} type="email" required value={inviteEmails[team.id] ?? ''} onChange={(event) => setInviteEmails((current) => ({ ...current, [team.id]: event.target.value }))} />
                  <Button type="submit" variant="outlined">Create invitation</Button>
                </form>}
              </div>
            ))}
            {invitation && <p role="status">One-time claim token: <code>{invitation.claim_token}</code> · Expires {prettyDate(invitation.expires_at)}. No email is sent by this prototype.</p>}
          </section>
        )}

        {idToken && (
          <>
            <div className="dashboard-toolbar">
              <div className="dashboard-tabs" role="group" aria-label="Estimate visibility">
                <button type="button" aria-pressed={view === 'mine'} onClick={() => { setView('mine'); setOpened(null); setDetail(null); }}>My estimates</button>
                <button type="button" aria-pressed={view === 'shared'} onClick={() => { setView('shared'); setOpened(null); setDetail(null); }}>Shared with me</button>
              </div>
              <span className="dashboard-count">{visible.length} {visible.length === 1 ? 'estimate' : 'estimates'}</span>
            </div>

            {loading ? (
              <div className="dashboard-loading" role="status"><CircularProgress size={24} aria-label="Loading estimates" /></div>
            ) : visible.length === 0 ? (
              <div className="dashboard-empty">
                <h2>{view === 'mine' ? 'No saved results yet' : 'No results have been shared with you'}</h2>
                <p>{view === 'mine' ? 'Run a calculation while signed in to save its result and source details here.' : 'When a team owner shares an estimate with you, it will appear here.'}</p>
                {view === 'mine' && <Button variant="contained" href="#/calculator">Open calculator</Button>}
              </div>
            ) : (
              <section className="dashboard-list" aria-label={view === 'mine' ? 'My saved estimates' : 'Estimates shared with me'}>
                {visible.map((estimate) => {
                  const isOpen = opened === estimate.id;
                  return (
                    <article className="dashboard-estimate" key={estimate.id}>
                      <div className="dashboard-estimate-main">
                        <div>
                          <h2>{estimate.title}</h2>
                          <p>{estimate.source_version} catalog · {estimate.methodology_version}</p>
                        </div>
                        <div className="dashboard-estimate-meta">
                          <span>{estimate.visibility === 'team' ? 'Team-shared' : 'Private'}</span>
                          <time dateTime={estimate.updated_at}>{prettyDate(estimate.updated_at)}</time>
                        </div>
                        <div className="dashboard-row-actions">
                          <button
                            type="button"
                            className="dashboard-open-button"
                            aria-expanded={isOpen}
                            onClick={() => void toggleDetails(estimate)}
                          >
                            {isOpen ? 'Close details' : 'View results'}
                          </button>
                          {estimate.access_role === 'owner' && (
                            <button type="button" className="dashboard-delete-button" onClick={() => void removeEstimate(estimate)}>Delete</button>
                          )}
                        </div>
                      </div>
                      {isOpen && (
                        <div className="dashboard-estimate-details">
                          {loadingDetail && <p role="status">Loading result details…</p>}
                          {detail?.id === estimate.id && (
                            <>
                              <p>Source: <a href={detail.result.source_url} target="_blank" rel="noopener noreferrer">{detail.result.source_name}</a> · v{detail.result.source_version}</p>
                              <p>Method: {detail.result.methodology_version}</p>
                              <div className="dashboard-result-lines">
                                {detail.result.results.map((line) => (
                                  <section key={line.factor_id} aria-label={line.activity}>
                                    <h3>{line.activity}</h3>
                                    <p>{line.geography_label ?? line.geography_code ?? 'Geography not stated'} · {line.quantity} × {line.reference_unit}</p>
                                    <ul>
                                      {line.indicators.map((indicator) => (
                                        <li key={indicator.code}>
                                          <span>{indicator.code} · {indicator.name}</span>
                                          <strong>{indicator.result_value} {indicator.result_unit}</strong>
                                        </li>
                                      ))}
                                    </ul>
                                  </section>
                                ))}
                              </div>
                            </>
                          )}
                        </div>
                      )}
                    </article>
                  );
                })}
              </section>
            )}
          </>
        )}
      </div>
    </SiteLayout>
  );
}
