'use client';

import { useEffect, useState } from 'react';
import { Badge, Btn } from '@/components/play/ui';
import {
  AVATAR_STYLE_OPTIONS,
  BACKGROUND_OPTIONS,
  CAREER_OPTIONS,
  DEFAULT_PLAYER_PROFILE,
  loadPlayerProfile,
  savePlayerProfile,
  type PlayerProfile,
} from '@/lib/play/player-profile';
import type { PlayApi } from '@/lib/play/types';

export function TitleScreen({ api }: { api: PlayApi }) {
  const inProgress = api.state.missionStage !== 'hq' || api.state.deliveries > 0;
  const [profile, setProfile] = useState<PlayerProfile>({ ...DEFAULT_PLAYER_PROFILE });
  const [status, setStatus] = useState('Create your player profile. It stays on this device.');
  const career = CAREER_OPTIONS.find((item) => item.value === profile.career) ?? CAREER_OPTIONS[0];

  useEffect(() => {
    try {
      const loaded = loadPlayerProfile(window.localStorage);
      setProfile(loaded.profile);
      setStatus(
        loaded.status === 'ok'
          ? 'Your saved player profile is ready.'
          : loaded.status === 'unavailable'
            ? 'Browser storage is unavailable. Your profile can be edited but cannot be saved.'
            : 'Choose your career and create your player.',
      );
    } catch {
      setStatus('Browser storage is unavailable. Your profile can be edited but cannot be saved.');
    }
  }, []);

  const startRun = () => {
    try {
      const saved = savePlayerProfile(window.localStorage, profile);
      if (!saved.ok) {
        setStatus('Profile could not be saved. Check your player name and browser storage.');
        return;
      }
      setProfile(saved.profile);
      setStatus('Player profile saved on this device.');
      api.go(2);
    } catch {
      setStatus('Profile could not be saved because browser storage is unavailable.');
    }
  };

  return (
    <div className="tgg-title">
      <p className="tgg-kicker">TGG WORLD · ACT I</p>
      <h1 className="tgg-wordmark">TRU GO GETTA</h1>
      <p className="tgg-lede">The Sound of the Streets</p>
      <p className="tgg-dim tgg-title-copy">
        Cordell runs on sound. One borrowed coupe, one 16-step session, one Vault receipt.
      </p>

      <section className="tgg-player-create" aria-labelledby="tgg-player-create-title">
        <header className="tgg-player-create-head">
          <div>
            <p className="tgg-kicker">YOUR WORLD STARTS HERE</p>
            <h2 id="tgg-player-create-title">Create your player</h2>
          </div>
          <span className="tgg-avatar-token" aria-hidden="true">TGG</span>
        </header>
        <div className="tgg-profile-grid">
          <label className="tgg-profile-field tgg-profile-name">
            Player name
            <input
              value={profile.displayName}
              maxLength={24}
              minLength={2}
              onChange={(event) => setProfile((current) => ({ ...current, displayName: event.currentTarget.value }))}
              autoComplete="nickname"
            />
          </label>
          <label className="tgg-profile-field">
            Career path
            <select
              value={profile.career}
              onChange={(event) => setProfile((current) => ({ ...current, career: event.currentTarget.value as PlayerProfile['career'] }))}
            >
              {CAREER_OPTIONS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
            </select>
          </label>
          <label className="tgg-profile-field">
            Background
            <select
              value={profile.background}
              onChange={(event) => setProfile((current) => ({ ...current, background: event.currentTarget.value as PlayerProfile['background'] }))}
            >
              {BACKGROUND_OPTIONS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
            </select>
          </label>
          <label className="tgg-profile-field">
            Avatar look
            <select
              value={profile.avatarStyle}
              onChange={(event) => setProfile((current) => ({ ...current, avatarStyle: event.currentTarget.value as PlayerProfile['avatarStyle'] }))}
            >
              {AVATAR_STYLE_OPTIONS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
            </select>
          </label>
        </div>
        <p className="tgg-profile-focus">{career.focus}</p>
        <p className="tgg-profile-status" role="status" aria-live="polite">{status}</p>
      </section>

      <div className="tgg-stack">
        <Btn variant="primary" wide onClick={startRun}>
          {inProgress ? 'Continue as ' + profile.displayName : 'Start as ' + profile.displayName}
        </Btn>
        <Btn wide onClick={() => api.go(4)}>Mission dossier</Btn>
        <Btn wide variant="ghost" onClick={() => api.go(10)}>Settings</Btn>
      </div>

      <div className="tgg-title-meta">
        <Badge>DEMO DATA</Badge>
        <Badge tone="warn">NO CURRENCY AWARDED</Badge>
        <Badge tone="sim">LOCAL SAVE</Badge>
      </div>

      <p className="tgg-footnote">
        Screen 01 of 12. Player identity is stored separately from mission progress in this browser.
        Nothing is sent to a server, and no button grants CR, REP, XP or royalties.
      </p>
    </div>
  );
}
