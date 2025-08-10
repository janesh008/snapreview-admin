'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';

type Theme = 'white' | 'dark-blue';

interface ThemeContextType {
  theme: Theme;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setTheme] = useState<Theme>('white');
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    const savedTheme = localStorage.getItem('theme') as Theme;
    if (savedTheme && (savedTheme === 'white' || savedTheme === 'dark-blue')) {
      setTheme(savedTheme);
    } else if (window.matchMedia('(prefers-color-scheme: dark)').matches) {
      setTheme('dark-blue');
    }
  }, []);

  useEffect(() => {
    if (mounted) {
      localStorage.setItem('theme', theme);
      // Remove any existing theme classes
      document.documentElement.classList.remove('dark', 'white');
      // Add the current theme class
      if (theme === 'dark-blue') {
        document.documentElement.classList.add('dark');
        document.documentElement.style.setProperty('--theme-type', 'dark-blue');
      } else {
        document.documentElement.classList.add('white');
        document.documentElement.style.setProperty('--theme-type', 'white');
      }
    }
  }, [theme, mounted]);

  const toggleTheme = () => {
    setTheme(prev => prev === 'white' ? 'dark-blue' : 'white');
  };

  if (!mounted) {
    return null;
  }

  return (
    <ThemeContext.Provider value={{ theme, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (context === undefined) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
}