import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { LandingPage } from './pages/LandingPage';
import { AuthPage } from './pages/AuthPage';
import { DashboardPage } from './pages/DashboardPage';
import { StockExplorerPage } from './pages/StockExplorerPage';
import { StockDetailsPage } from './pages/StockDetailsPage';
import { BacktestingPage } from './pages/BacktestingPage';
import { PortfolioOptimizerPage } from './pages/PortfolioOptimizerPage';
import { CorrelationNetworkPage } from './pages/CorrelationNetworkPage';
import { TradeHistoryPage } from './pages/TradeHistoryPage';
import { PerformanceAnalyticsPage } from './pages/PerformanceAnalyticsPage';
import { ProfileSettingsPage } from './pages/ProfileSettingsPage';

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/auth" element={<AuthPage />} />
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/stocks" element={<StockExplorerPage />} />
          <Route path="/stocks/:symbol" element={<StockDetailsPage />} />
          <Route path="/backtesting" element={<BacktestingPage />} />
          <Route path="/optimizer" element={<PortfolioOptimizerPage />} />
          <Route path="/network" element={<CorrelationNetworkPage />} />
          <Route path="/trades" element={<TradeHistoryPage />} />
          <Route path="/analytics" element={<PerformanceAnalyticsPage />} />
          <Route path="/profile" element={<ProfileSettingsPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
