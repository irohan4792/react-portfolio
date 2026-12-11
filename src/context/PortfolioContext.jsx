import React, { useCallback, useEffect, useState } from 'react';
import { defaultPortfolio } from '../data/defaultPortfolio';
import { PortfolioContext } from './usePortfolio';

export function PortfolioProvider({ children }) {
  const [portfolio, setPortfolio] = useState(defaultPortfolio);
  const [isLoading, setIsLoading] = useState(true);
  const [isLiveData, setIsLiveData] = useState(false);
  const [error, setError] = useState(null);

  const setPortfolioData = useCallback((data, live = true) => {
    if (!data || !data.profile) return;
    setPortfolio((prev) => ({ ...prev, ...data }));
    setIsLiveData(live);
    setError(null);
    if (typeof document !== 'undefined' && data.profile.fullName) {
      document.title = `Portfolio | ${data.profile.fullName}`;
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();

    fetch('/api/portfolio', { signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) {
          const payload = await res.json().catch(() => ({}));
          throw new Error(payload.error || `Request failed with status ${res.status}`);
        }
        return res.json();
      })
      .then((data) => {
        if (data && data.profile) {
          setPortfolioData(data, true);
        }
      })
      .catch((err) => {
        if (err.name !== 'AbortError') {
          console.warn('Portfolio API unavailable, using fallback data:', err.message);
          setError(err.message);
        }
      })
      .finally(() => {
        setIsLoading(false);
      });

    return () => controller.abort();
  }, [setPortfolioData]);

  return (
    <PortfolioContext.Provider
      value={{ portfolio, isLoading, isLiveData, error, setPortfolioData }}
    >
      {children}
    </PortfolioContext.Provider>
  );
}
