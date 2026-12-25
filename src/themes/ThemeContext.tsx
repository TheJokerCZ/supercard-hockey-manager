import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { DESIGN_THEMES, DesignThemeId, DesignThemeMeta, getDesignThemeMeta } from './designThemes';

const STORAGE_KEY = 'iceclash_hm_design_v4';

interface ThemeContextValue {
  themeId: DesignThemeId;
  themeMeta: DesignThemeMeta;
  setThemeId: (id: DesignThemeId) => void;
  isStudioOpen: boolean;
  openStudio: () => void;
  closeStudio: () => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  themeId: 'pil-broadcast',
  themeMeta: DESIGN_THEMES[0],
  setThemeId: () => {},
  isStudioOpen: false,
  openStudio: () => {},
  closeStudio: () => {},
});

function loadInitialTheme(): DesignThemeId {
  if (typeof window === 'undefined') return 'pil-broadcast';
  try {
    const saved = localStorage.getItem(STORAGE_KEY) as DesignThemeId | null;
    if (saved && DESIGN_THEMES.some((t) => t.id === saved)) {
      return saved;
    }
  } catch {
    // Ignore storage read errors
  }
  return 'pil-broadcast';
}

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [themeId, setThemeIdState] = useState<DesignThemeId>(() => loadInitialTheme());
  const [isStudioOpen, setIsStudioOpen] = useState(false);

  const setThemeId = useCallback((id: DesignThemeId) => {
    setThemeIdState(id);
    try {
      localStorage.setItem(STORAGE_KEY, id);
    } catch {
      // Ignore storage write errors
    }
  }, []);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-theme', themeId);
      const meta = getDesignThemeMeta(themeId);
      const themeColor = document.querySelector('meta[name="theme-color"]');
      if (themeColor) {
        themeColor.setAttribute('content', meta.swatches[0]);
      }
    }
  }, [themeId]);

  const openStudio = useCallback(() => setIsStudioOpen(true), []);
  const closeStudio = useCallback(() => setIsStudioOpen(false), []);

  return (
    <ThemeContext.Provider
      value={{
        themeId,
        themeMeta: getDesignThemeMeta(themeId),
        setThemeId,
        isStudioOpen,
        openStudio,
        closeStudio,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
};

export function useDesignTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}
