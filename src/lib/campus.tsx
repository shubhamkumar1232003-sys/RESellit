import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { apiRequest } from './api';

export interface CampusOption {
  name: string;
  count: number;
}

interface CampusContextValue {
  selectedCampus: string; // 'all' or campus name
  campuses: CampusOption[];
  setSelectedCampus: (campus: string) => void;
  refreshCampuses: () => Promise<void>;
}

const STORAGE_KEY = 'resellit_selected_campus';

function getInitialCampus(): string {
  try {
    return localStorage.getItem(STORAGE_KEY) || 'all';
  } catch {
    return 'all';
  }
}

const CampusContext = createContext<CampusContextValue>({
  selectedCampus: 'all',
  campuses: [],
  setSelectedCampus: () => {},
  refreshCampuses: async () => {},
});

export function CampusProvider({ children }: { children: ReactNode }) {
  const [selectedCampus, setSelectedCampusState] = useState<string>(getInitialCampus);
  const [campuses, setCampuses] = useState<CampusOption[]>([]);

  const refreshCampuses = useCallback(async () => {
    try {
      const res = await apiRequest<{ campuses: CampusOption[] }>('/api/campuses');
      if (Array.isArray(res.campuses)) {
        setCampuses(res.campuses);
      }
    } catch {
      // Keep previous list on transient failure
    }
  }, []);

  useEffect(() => {
    void refreshCampuses();
  }, [refreshCampuses]);

  const setSelectedCampus = useCallback((campus: string) => {
    const clean = campus.trim() || 'all';
    setSelectedCampusState(clean);
    try {
      localStorage.setItem(STORAGE_KEY, clean);
    } catch {
      // ignore storage errors
    }
  }, []);

  return (
    <CampusContext.Provider value={{ selectedCampus, campuses, setSelectedCampus, refreshCampuses }}>
      {children}
    </CampusContext.Provider>
  );
}

export function useCampus(): CampusContextValue {
  return useContext(CampusContext);
}
