import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { sidraApi } from '../services/api';
import { Category } from '../types/sidra';
import { useAuth } from './AuthContext';

interface CategoryState {
  categories: Category[];
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
}
const Context = createContext<CategoryState | undefined>(undefined);

export function CategoryProvider({ children }: React.PropsWithChildren) {
  const { user } = useAuth();
  const userId = user?._id;
  const [categories, setCategories] = useState<Category[]>([]);
  const [owner, setOwner] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestId = useRef(0);
  const refresh = useCallback(async () => {
    const id = ++requestId.current;
    if (!userId) { setCategories([]); setOwner(null); setError(null); setLoading(false); return; }
    setLoading(true);
    try {
      const result = await sidraApi.getCategories();
      if (id !== requestId.current) return;
      setCategories(result.categories);
      setOwner(userId);
      setError(null);
    } catch (err) {
      if (id === requestId.current) setError(err instanceof Error ? err.message : 'Could not load categories.');
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }, [userId]);
  useEffect(() => {
    let cancelled = false;
    const requests = requestId;
    void Promise.resolve().then(() => { if (!cancelled) void refresh(); });
    return () => { cancelled = true; requests.current++; };
  }, [refresh]);
  return <Context.Provider value={{ categories: owner === userId ? categories : [], loading, error, refresh }}>{children}</Context.Provider>;
}
export function useCategories() {
  const value = useContext(Context);
  if (!value) throw new Error('useCategories requires CategoryProvider');
  return value;
}
