import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { isMockDataMode } from '../../lib/dataSource';
import { mockStore } from '../../services/mockStore';
import { getMyDonor, getMyProfile } from '../../services/profile';
import { AuthContext } from './auth-context';
import { createAuthDraft } from '../../utils/authDraft';

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [donor, setDonor] = useState(null);
  const [loading, setLoading] = useState(true);
  const [profileError, setProfileError] = useState(null);
  const generation = useRef(0);
  const drafts = useRef(null);
  if (drafts.current === null) drafts.current = createAuthDraft();

  const loadProfile = useCallback(async (user) => {
    const current = ++generation.current;
    if (!user) {
      setProfile(null);
      setDonor(null);
      setProfileError(null);
      return;
    }
    try {
      const [p, d] = await Promise.all([getMyProfile(user.id), getMyDonor(user.id)]);
      if (current !== generation.current) return;
      setProfile(p);
      setDonor(d);
      setProfileError(null);
    } catch (error) {
      if (current === generation.current) setProfileError(error.message);
    }
  }, []);

  useEffect(() => {
    let active = true;

    const { data: listener } = isMockDataMode
      ? mockStore.subscribeAuth((event, next) => {
          if (!active) return;
          const sameUser = drafts.current.transition(next?.user?.id ?? null);
          setSession(next);
          if (sameUser && event !== 'INITIAL_SESSION') return;
          const current = ++generation.current;
          setLoading(true);
          setProfile(null);
          setDonor(null);
          setProfileError(null);
          setTimeout(() => {
            if (!active || current !== generation.current) return;
            loadProfile(next?.user ?? null).finally(() => { if (active && generation.current === current + 1) setLoading(false); });
          }, 0);
        })
      : supabase.auth.onAuthStateChange((event, next) => {
      if (!active) return;
      const sameUser = drafts.current.transition(next?.user?.id ?? null);
      setSession(next);
      // Supabase emits SIGNED_IN when the browser tab regains focus.
      // Keep mounted forms and profile data for the existing account.
      if (sameUser && event !== 'INITIAL_SESSION') {
        if (event === 'USER_UPDATED') setTimeout(() => {
          if (active) void loadProfile(next?.user ?? null);
        }, 0);
        return;
      }
      const current = ++generation.current;
      setLoading(true);
      setProfile(null);
      setDonor(null);
      setProfileError(null);
      // Defer the database call so it does not run inside the auth callback.
      setTimeout(() => {
        if (!active || current !== generation.current) return;
        loadProfile(next?.user ?? null).finally(() => { if (active && generation.current === current + 1) setLoading(false); });
      }, 0);
    });

    return () => {
      active = false;
      generation.current += 1;
      listener.subscription.unsubscribe();
    };
  }, [loadProfile]);

  const refreshProfile = useCallback(() => loadProfile(session?.user ?? null), [loadProfile, session]);

  const value = useMemo(
    () => ({
      session,
      user: session?.user ?? null,
      profile,
      donor,
      loading,
      profileError,
      isAdmin: profile?.role === 'admin',
      refreshProfile,
      readRegisterDraft: () => drafts.current.read(session?.user?.id),
      writeRegisterDraft: (value) => drafts.current.write(session?.user?.id, value),
      clearRegisterDraft: () => drafts.current.clear(),
    }),
    [session, profile, donor, loading, profileError, refreshProfile],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
