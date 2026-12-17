import { useEffect } from 'react';
import { Routes, Route, useNavigate } from 'react-router-dom';
import { AppProvider, useApp } from './context/AppContext';
import AppShell from './components/layout/AppShell';
import { Toaster } from 'react-hot-toast';

import Dashboard from './pages/Dashboard';
import POSSales from './pages/POSSales';
import CreditSales from './pages/CreditSales';
import Products from './pages/Products';
import Categories from './pages/Categories';
import Inventory from './pages/Inventory';
import Suppliers from './pages/Suppliers';
import Customers from './pages/Customers';
import Finance from './pages/Finance';
import HumanResources from './pages/HumanResources';
import Expenses from './pages/Expenses';
import Reports from './pages/Reports';
import UsersRoles from './pages/UsersRoles';
import Settings from './pages/Settings';
import { FinanceDashboard } from './pages/FinanceDashboard';
import { ChartOfAccounts } from './pages/chartofAccounts';
import Purchases from './pages/Purchases.jsx';

import { PurchaseManager } from './components/ui/PurchaseManager.jsx';
import TrialBalance from './components/ui/TrialBalance.jsx';
import { BalanceSheet } from './components/ui/BalanceSheet.jsx';
import { ProfitAndLoss } from './components/ui/ProfitAndLoss';
import { DailyCashRegister } from './components/ui/DailyCashRegister';
import { SalesAndMargins } from './components/ui/SalesAndMargins';
import { InventoryValuation } from './components/ui/InventoryValuation';
import { ItemCardexLedger } from './components/ui/ItemCardexLedger';
import { PeakHourAnalytics } from './components/ui/PeakHourAnalytics';
import { ReturnsAndVoidsLog } from './components/ui/ReturnsAndVoidsLog';
import { StockAging } from './components/ui/StockAging';
import { CustomerStatement } from './components/ui/CustomerStatement';
import { VendorLedger } from './components/ui/VendorLedger';

import Login from './pages/Login.jsx';

function ERPContent() {
  const { activeModule, activeReport, currentUser, refreshAllData } = useApp();
  const navigate = useNavigate();

  const isAuthenticated = !!localStorage.getItem('token');

  // Refresh shared ERP data when switching modules or reports
  useEffect(() => {
    if (!isAuthenticated) return;
    refreshAllData();
  }, [activeModule, activeReport, isAuthenticated, refreshAllData]);

  const handleLogout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('isLoggedIn');
    localStorage.removeItem('erp_active_module');
    localStorage.removeItem('erp_active_report');
    navigate('/login');
  };

  if (!isAuthenticated) {
    return <Login />;
  }

  // Render operations and supply-chain report components by reportId
  const renderReportById = (reportId) => {
    switch (reportId) {
      case 'daily_register_report':
        return <DailyCashRegister />;
      case 'product_margin_report':
        return <SalesAndMargins />;
      case 'inventory_report':
        return <InventoryValuation />;
      case 'item_ledger':
        return <ItemCardexLedger />;
      case 'peak_hours_report':
        return <PeakHourAnalytics />;
      case 'void_returns_report':
        return <ReturnsAndVoidsLog />;
      case 'stock_aging':
        return <StockAging />;
      case 'customer_statement':
        return <CustomerStatement />;
      case 'vendor_statement':
        return <VendorLedger />;
      default:
        return null;
    }
  };

  const renderModule = () => {
    if (activeModule === 'Trial Balance') {
      return <TrialBalance />;
    }

    if (activeModule === 'Profit & Loss') {
      return <ProfitAndLoss />;
    }

    if (activeModule === 'Balance Sheet') {
      return <BalanceSheet />;
    }

    if (activeModule === 'Operations Report' || activeModule === 'Supply Chain Reports') {
      return renderReportById(activeReport) || <Reports />;
    }

    switch (activeModule) {
      case 'Dashboard':
        return <Dashboard />;
      case 'POS Sales':
        return <POSSales />;
      case 'Credit Sales':
        return <CreditSales />;
      case 'Products':
        return <Products />;
      case 'Categories':
        return <Categories />;
      case 'Inventory':
        return <Inventory />;
      case 'Purchase Manager':
        return <PurchaseManager />;
      case 'Purchases':
        return <Purchases />;
      case 'Suppliers':
        return <Suppliers />;
      case 'Customers':
        return <Customers />;
      case 'Finance Dashboard':
        return <FinanceDashboard />;
      case 'Chart of Accounts':
        return <ChartOfAccounts />;
      case 'Finance':
        return <Finance />;
      case 'Expenses':
        return <Expenses />;
      case 'Reports':
        if (activeReport === 'trial_balance') {
          return <TrialBalance />;
        }
        if (activeReport === 'pl_statement') {
          return <ProfitAndLoss />;
        }
        return renderReportById(activeReport) || <Reports />;
      case 'Human Resources':
        return <HumanResources />;
      case 'Users & Roles':
        return <UsersRoles />;
      case 'Settings':
        return <Settings />;
      default:
        return <Dashboard />;
    }
  };

  return (
    <AppShell
      user={currentUser || { name: 'Admin User', role: 'Administrator' }}
      onLogout={handleLogout}
    >
      {renderModule()}
    </AppShell>
  );
}

function App() {
  return (
    <AppProvider>
      <Toaster position="top-right" />
      <Routes>
        <Route path="/reports/trial-balance" element={<TrialBalance />} />
        <Route path="/reports/profit-loss" element={<ProfitAndLoss />} />
        <Route path="/*" element={<ERPContent />} />
      </Routes>
    </AppProvider>
  );
}

export default App;