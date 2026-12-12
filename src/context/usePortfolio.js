import { createContext, useContext } from 'react';
import { defaultPortfolio } from '../data/defaultPortfolio';

export const PortfolioContext = createContext({
  portfolio: defaultPortfolio,
  isLoading: false,
  isLiveData: false,
  error: null,
  setPortfolioData: () => {},
});

export function usePortfolio() {
  return useContext(PortfolioContext);
}
