import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { getMyDonor, getMyProfile } from '../../services/profile';
import { AuthContext } from './auth-context';

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [donor, setDonor] = useState(null);
  const [loading, setLoading] = useState(true);
  const [profileError, setProfileError] = useState(null);
  const generation = useRef(0);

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

    const { data: listener } = supabase.auth.onAuthStateChange((_event, next) => {
      if (!active) return;
      const current = ++generation.current;
      setLoading(true);
      setSession(next);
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
    }),
    [session, profile, donor, loading, profileError, refreshProfile],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
