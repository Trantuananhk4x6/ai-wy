'use client';
import { useActionState, useEffect, useState } from 'react';
import { Check, KeyRound, User } from 'lucide-react';
import { changePasswordAction, updateProfileAction } from '../actions';

export type ProfileSettingsLabels = {
  profileTitle: string;
  name: string;
  profession: string;
  saveProfile: string;
  profileSaved: string;
  changePassword: string;
  currentPassword: string;
  newPassword: string;
  passwordSaved: string;
  errWrongPassword: string;
  errWeakPassword: string;
};

export function ProfileSettings({ initialName, initialProfession, labels }: {
  initialName: string;
  initialProfession: string;
  labels: ProfileSettingsLabels;
}) {
  const [name, setName] = useState(initialName);
  const [profession, setProfession] = useState(initialProfession);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');

  const [profileState, profileAction, profilePending] = useActionState(updateProfileAction, null);
  const [pwState, pwAction, pwPending] = useActionState(changePasswordAction, null);

  useEffect(() => {
    if (pwState && 'ok' in pwState) {
      setCurrentPassword('');
      setNewPassword('');
    }
  }, [pwState]);

  function passwordErrorText(code: string) {
    if (code === 'WRONG_PASSWORD') return labels.errWrongPassword;
    if (code === 'WEAK_PASSWORD') return labels.errWeakPassword;
    return code;
  }

  return (
    <section className="mt-8 grid gap-6 md:grid-cols-2">
      <form action={profileAction} className="glass flex flex-col justify-between gap-4 p-5">
        <div className="space-y-4">
          <h2 className="flex items-center gap-2 text-lg font-bold">
            <User size={18} className="text-cyan" />
            {labels.profileTitle}
          </h2>
          <label className="block text-sm">
            <span className="text-mute">{labels.name}</span>
            <input
              name="name"
              required
              maxLength={100}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="input mt-1"
              autoComplete="name"
            />
          </label>
          <label className="block text-sm">
            <span className="text-mute">{labels.profession}</span>
            <input
              name="profession"
              maxLength={100}
              value={profession}
              onChange={(e) => setProfession(e.target.value)}
              className="input mt-1"
            />
          </label>
        </div>

        <div className="space-y-3">
          {profileState && 'ok' in profileState && (
            <p className="flex items-center gap-2 rounded-lg border border-ok/40 bg-ok/10 p-3 text-sm text-ok" role="status">
              <Check size={14} />{labels.profileSaved}
            </p>
          )}
          {profileState && 'error' in profileState && (
            <p className="rounded-lg border border-danger/40 bg-danger/10 p-3 text-sm text-danger" role="alert">
              {profileState.error}
            </p>
          )}
          <button type="submit" disabled={profilePending} className="btn btn-primary w-full sm:w-auto">
            {labels.saveProfile}
          </button>
        </div>
      </form>

      <form action={pwAction} className="glass flex flex-col justify-between gap-4 p-5">
        <div className="space-y-4">
          <h2 className="flex items-center gap-2 text-lg font-bold">
            <KeyRound size={18} className="text-violet" />
            {labels.changePassword}
          </h2>
          <label className="block text-sm">
            <span className="text-mute">{labels.currentPassword}</span>
            <input
              name="currentPassword"
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="input mt-1"
              autoComplete="current-password"
            />
          </label>
          <label className="block text-sm">
            <span className="text-mute">{labels.newPassword}</span>
            <input
              name="newPassword"
              type="password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="input mt-1"
              autoComplete="new-password"
            />
          </label>
        </div>

        <div className="space-y-3">
          {pwState && 'ok' in pwState && (
            <p className="flex items-center gap-2 rounded-lg border border-ok/40 bg-ok/10 p-3 text-sm text-ok" role="status">
              <Check size={14} />{labels.passwordSaved}
            </p>
          )}
          {pwState && 'error' in pwState && (
            <p className="rounded-lg border border-danger/40 bg-danger/10 p-3 text-sm text-danger" role="alert">
              {passwordErrorText(pwState.error)}
            </p>
          )}
          <button type="submit" disabled={pwPending} className="btn btn-ghost w-full sm:w-auto">
            {labels.changePassword}
          </button>
        </div>
      </form>
    </section>
  );
}
