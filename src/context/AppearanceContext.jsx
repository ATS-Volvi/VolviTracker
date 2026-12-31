import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';

const THEME_STORAGE_KEY = 'volvitech_theme';
const SCALE_STORAGE_KEY = 'volvitech_ui_scale';

export const UI_SCALE_STEPS = [80, 90, 100, 110, 125, 150];

const AppearanceContext = createContext(null);

const getInitialTheme = () => {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {}
  return 'light';
};

const getInitialScale = () => {
  try {
    const saved = Number(localStorage.getItem(SCALE_STORAGE_KEY));
    if (UI_SCALE_STEPS.includes(saved)) return saved;
  } catch {}
  return 100;
};

export const AppearanceProvider = ({ children }) => {
  const [theme, setThemeState] = useState(getInitialTheme);
  const [uiScale, setUiScaleState] = useState(getInitialScale);

  // Sync dark mode class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {}
  }, [theme]);

  // Sync Windows-style UI scale factor on <html>
  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--ui-scale', String(uiScale / 100));
    try {
      localStorage.setItem(SCALE_STORAGE_KEY, String(uiScale));
    } catch {}
  }, [uiScale]);

  const setTheme = useCallback((nextTheme) => {
    setThemeState(nextTheme === 'dark' ? 'dark' : 'light');
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const setUiScale = useCallback((nextScale) => {
    const num = Number(nextScale);
    if (UI_SCALE_STEPS.includes(num)) {
      setUiScaleState(num);
    }
  }, []);

  const increaseScale = useCallback(() => {
    setUiScaleState((prev) => {
      const idx = UI_SCALE_STEPS.indexOf(prev);
      if (idx === -1) return 100;
      return UI_SCALE_STEPS[Math.min(idx + 1, UI_SCALE_STEPS.length - 1)];
    });
  }, []);

  const decreaseScale = useCallback(() => {
    setUiScaleState((prev) => {
      const idx = UI_SCALE_STEPS.indexOf(prev);
      if (idx === -1) return 100;
      return UI_SCALE_STEPS[Math.max(idx - 1, 0)];
    });
  }, []);

  const resetScale = useCallback(() => {
    setUiScaleState(100);
  }, []);

  return (
    <AppearanceContext.Provider
      value={{
        theme,
        isDark: theme === 'dark',
        setTheme,
        toggleTheme,
        uiScale,
        scaleSteps: UI_SCALE_STEPS,
        setUiScale,
        increaseScale,
        decreaseScale,
        resetScale,
        canDecreaseScale: UI_SCALE_STEPS.indexOf(uiScale) > 0,
        canIncreaseScale: UI_SCALE_STEPS.indexOf(uiScale) < UI_SCALE_STEPS.length - 1
      }}
    >
      {children}
    </AppearanceContext.Provider>
  );
};

export const useAppearance = () => {
  const ctx = useContext(AppearanceContext);
  if (!ctx) {
    throw new Error('useAppearance must be used within an AppearanceProvider');
  }
  return ctx;
};
