'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

import { accountService } from '@/features/account/services/account';

const CustomerContext = createContext(null);

async function loadCustomer() {
  try {
    return await accountService.me();
  } catch {
    return null;
  }
}

/** Holds the signed-in customer (read from the HttpOnly session via /api/customer/me). */
export function CustomerProvider({ children }) {
  const [state, setState] = useState({ customer: null, loading: true });

  const refresh = useCallback(async () => {
    setState({ customer: await loadCustomer(), loading: false });
  }, []);

  const signOut = useCallback(async () => {
    await accountService.logout().catch(() => null);
    setState({ customer: null, loading: false });
  }, []);

  useEffect(() => {
    let active = true;
    loadCustomer().then((customer) => {
      if (active) setState({ customer, loading: false });
    });
    return () => {
      active = false;
    };
  }, []);

  const value = useMemo(() => ({ ...state, refresh, signOut }), [state, refresh, signOut]);
  return <CustomerContext.Provider value={value}>{children}</CustomerContext.Provider>;
}

export function useCustomer() {
  const context = useContext(CustomerContext);
  if (!context) throw new Error('useCustomer must be used inside <CustomerProvider>.');
  return context;
}
