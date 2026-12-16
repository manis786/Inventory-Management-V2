import React, { useState, useMemo } from 'react';
import { useApp } from '../context/AppContext';
import { Table } from '../components/ui/Table';
import { Button } from '../components/ui/Button';
import { Card, CardContent } from '../components/ui/Card';
import { Input } from '../components/ui/Input';
import { Select } from '../components/ui/Select';
import { Modal } from '../components/ui/Modal';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { StatusBadge } from '../components/shared/StatusBadge';
import { formatPKR, formatDate } from '../data/store';
import {
  PlusCircle, Trash2, X, BarChart3, Receipt,
  Calendar, Filter, Printer, CheckCircle2, Clock
} from 'lucide-react';
import { EXPENSE_CATEGORIES } from '../data/expenses';

export function Expenses() {
  const {
    expenses = [],
    addExpense,
    deleteExpense,
    addToast
  } = useApp();

  const today = new Date().toISOString().split('T')[0];
  const firstDayOfMonth = new Date(
    new Date().getFullYear(),
    new Date().getMonth(),
    1
  ).toISOString().split('T')[0];

  // Active View Tab ('overview' | 'report')
  const [activeTab, setActiveTab] = useState('overview');

  // Dialog States
  const [modalOpen, setModalOpen] = useState(false);
  const [formData, setFormData] = useState({
    title: '',
    category: 'Salaries & Wages',
    amount: '',
    date: '',
    paymentMethod: 'Cash',
    status: 'Paid',
    branch: 'Karachi HQ',
    description: ''
  });

  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [expToDelete, setExpToDelete] = useState(null);

  // Sorting / Pagination for Main Ledger
  const [sortColumn, setSortColumn] = useState('date');
  const [sortDirection, setSortDirection] = useState('desc');
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 12;

  // Report Filters
  const [reportFromDate, setReportFromDate] = useState(firstDayOfMonth);
  const [reportToDate, setReportToDate] = useState(today);
  const [reportCategory, setReportCategory] = useState('ALL');
  const [reportBranch, setReportBranch] = useState('ALL');
  const [reportStatus, setReportStatus] = useState('ALL');

  // Aggregate totals (All Expenses)
  const totalSpentPaid = expenses
    .filter(e => e.status === 'Paid')
    .reduce((sum, e) => sum + Number(e.amount || 0), 0);

  const totalPending = expenses
    .filter(e => e.status === 'Pending')
    .reduce((sum, e) => sum + Number(e.amount || 0), 0);

  // Dynamic spent per category from expenses state
  const getCategoryStats = (sourceList = expenses) => {
    return EXPENSE_CATEGORIES.map((cat) => {
      const spentVal = sourceList
        .filter(e => e.category === cat.name && e.status === 'Paid')
        .reduce((sum, e) => sum + Number(e.amount || 0), 0);
      const pendingVal = sourceList
        .filter(e => e.category === cat.name && e.status === 'Pending')
        .reduce((sum, e) => sum + Number(e.amount || 0), 0);
      const budgetVal = Number(cat.budget || 0);
      const pct = budgetVal > 0 ? Math.min(100, Math.round((spentVal / budgetVal) * 100)) : 0;
      const remaining = budgetVal - spentVal;
      return {
        ...cat,
        spent: spentVal,
        pending: pendingVal,
        budget: budgetVal,
        pct,
        remaining
      };
    });
  };

  const categoryStats = getCategoryStats(expenses);

  // Filtered Expenses for Report Tab
  const filteredReportExpenses = useMemo(() => {
    return (expenses || []).filter((exp) => {
      const expDate = String(exp.date || '').slice(0, 10);
      if (reportFromDate && expDate && expDate < reportFromDate) return false;
      if (reportToDate && expDate && expDate > reportToDate) return false;
      if (reportCategory !== 'ALL' && exp.category !== reportCategory) return false;
      if (reportBranch !== 'ALL' && (exp.branch || 'Karachi HQ') !== reportBranch) return false;
      if (reportStatus !== 'ALL' && exp.status !== reportStatus) return false;
      return true;
    });
  }, [expenses, reportFromDate, reportToDate, reportCategory, reportBranch, reportStatus]);

  const reportSummary = useMemo(() => {
    const paidTotal = filteredReportExpenses
      .filter(e => e.status === 'Paid')
      .reduce((sum, e) => sum + Number(e.amount || 0), 0);
    const pendingTotal = filteredReportExpenses
      .filter(e => e.status === 'Pending')
      .reduce((sum, e) => sum + Number(e.amount || 0), 0);
    const totalAll = filteredReportExpenses
      .reduce((sum, e) => sum + Number(e.amount || 0), 0);

    const activeCategories = reportCategory === 'ALL'
      ? EXPENSE_CATEGORIES
      : EXPENSE_CATEGORIES.filter(c => c.name === reportCategory);

    const totalBudget = activeCategories.reduce((sum, c) => sum + Number(c.budget || 0), 0);
    const utilizationPct = totalBudget > 0 ? Math.min(100, Math.round((paidTotal / totalBudget) * 100)) : 0;

    return {
      paidTotal,
      pendingTotal,
      totalAll,
      totalBudget,
      utilizationPct,
      count: filteredReportExpenses.length
    };
  }, [filteredReportExpenses, reportCategory]);

  const reportCategoryBreakdown = useMemo(() => {
    const base = getCategoryStats(filteredReportExpenses);
    if (reportCategory === 'ALL') return base;
    return base.filter(item => item.name === reportCategory);
  }, [filteredReportExpenses, reportCategory]);

  const handleFormSubmit = async (e) => {
    e.preventDefault();
    if (!formData.title.trim() || !formData.amount || Number(formData.amount) <= 0) {
      addToast('Please fill out expense title and amount', 'error');
      return;
    }

    await addExpense({
      title: formData.title,
      category: formData.category,
      amount: Number(formData.amount),
      date: formData.date || new Date().toISOString().split('T')[0],
      paymentMethod: formData.paymentMethod,
      status: formData.status,
      branch: formData.branch,
      description: formData.description
    });

    setModalOpen(false);
  };

  const handleOpenAdd = () => {
    setFormData({
      title: '',
      category: 'Salaries & Wages',
      amount: '',
      date: new Date().toISOString().split('T')[0],
      paymentMethod: 'Cash',
      status: 'Paid',
      branch: 'Karachi HQ',
      description: ''
    });
    setModalOpen(true);
  };

  const handleOpenDelete = (exp) => {
    setExpToDelete(exp);
    setDeleteConfirmOpen(true);
  };

  const handleConfirmDelete = async () => {
    if (expToDelete) {
      await deleteExpense(expToDelete._id || expToDelete.id);
      setDeleteConfirmOpen(false);
      setExpToDelete(null);
    }
  };

  const handleSort = (column, direction) => {
    setSortColumn(column);
    setSortDirection(direction);
  };

  const sorted = [...expenses].sort((a, b) => {
    const aVal = a[sortColumn];
    const bVal = b[sortColumn];
    if (typeof aVal === 'string') {
      return sortDirection === 'asc' ? aVal.localeCompare(bVal) : bVal.localeCompare(aVal);
    }
    return sortDirection === 'asc' ? (Number(aVal) || 0) - (Number(bVal) || 0) : (Number(bVal) || 0) - (Number(aVal) || 0);
  });

  const totalItems = sorted.length;
  const paginated = sorted.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  const columns = [
    {
      key: '_id',
      label: 'ID',
      sortable: true,
      render: (row) => <span className="font-mono text-xs text-slate-500">{row.id || (row._id ? `EXP-${row._id.slice(-5).toUpperCase()}` : '')}</span>
    },
    { key: 'date', label: 'Billing Date', sortable: true },
    {
      key: 'title',
      label: 'Expense Item',
      sortable: true,
      render: (row) => (
        <div className="flex flex-col">
          <span className="font-bold text-slate-800 dark:text-slate-100">{row.title}</span>
          <span className="text-[10px] text-slate-400">{row.description || 'No remarks'}</span>
        </div>
      )
    },
    { key: 'category', label: 'Category Group', sortable: true },
    {
      key: 'amount',
      label: 'Amount Paid',
      sortable: true,
      render: (row) => <span className="font-black text-rose-600 dark:text-rose-450">{formatPKR(row.amount)}</span>
    },
    {
      key: 'paymentMethod',
      label: 'Receipt method',
      render: (row) => <span className="text-slate-500 font-semibold">{row.paymentMethod}</span>
    },
    { key: 'branch', label: 'Cost Branch', className: 'hidden md:table-cell' },
    {
      key: 'status',
      label: 'Status',
      sortable: true,
      render: (row) => <StatusBadge status={row.status} />
    },
    {
      key: 'actions',
      label: 'Actions',
      sortable: false,
      className: 'text-right',
      render: (row) => (
        <Button
          variant="ghost"
          size="sm"
          className="p-1 h-auto text-rose-500 hover:text-rose-700"
          icon={Trash2}
          onClick={() => handleOpenDelete(row)}
        />
      )
    }
  ];

  const reportColumns = [
    {
      key: 'date',
      label: 'Date',
      render: (row) => <span className="text-xs font-medium">{row.date ? formatDate(row.date) : '-'}</span>
    },
    {
      key: 'title',
      label: 'Expense Title',
      render: (row) => (
        <div className="flex flex-col">
          <span className="font-bold text-xs text-slate-800 dark:text-slate-100">{row.title}</span>
          {row.description && <span className="text-[10px] text-slate-400">{row.description}</span>}
        </div>
      )
    },
    { key: 'category', label: 'Category', className: 'text-xs font-semibold' },
    { key: 'branch', label: 'Branch', className: 'text-xs text-slate-500', render: (row) => row.branch || 'Karachi HQ' },
    { key: 'paymentMethod', label: 'Method', className: 'text-xs text-slate-500' },
    {
      key: 'status',
      label: 'Status',
      render: (row) => <StatusBadge status={row.status} />
    },
    {
      key: 'amount',
      label: 'Amount',
      className: 'text-right',
      render: (row) => <span className="font-black text-xs text-rose-600 dark:text-rose-400">{formatPKR(row.amount)}</span>
    }
  ];

  return (
    <div className="space-y-5 animate-fade-in">
      {/* Header section */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 pb-4 border-b border-slate-100 dark:border-slate-800 no-print">
        <div>
          <h1 className="text-xl md:text-2xl font-black text-slate-800 dark:text-white tracking-tight">
            Operating Expenses (OPEX)
          </h1>
          <p className="text-xs text-slate-400 dark:text-slate-500">
            Record branch utility bills, custom shopping bags, delivery fuels, and employee payrolls.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {activeTab === 'report' && (
            <Button
              variant="outline"
              size="sm"
              icon={Printer}
              onClick={() => window.print()}
            >
              Print Report
            </Button>
          )}
          <Button
            variant="primary"
            size="sm"
            icon={PlusCircle}
            onClick={handleOpenAdd}
          >
            Record Expense voucher
          </Button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 no-print">
        <button
          type="button"
          onClick={() => setActiveTab('overview')}
          className={`px-4 py-2.5 text-xs font-bold transition-all flex items-center gap-2 border-b-2 cursor-pointer ${
            activeTab === 'overview'
              ? 'border-b-indigo-600 text-indigo-600 dark:text-indigo-400 font-black'
              : 'border-b-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
          }`}
        >
          <Receipt className="w-3.5 h-3.5" /> Expenses &amp; Budgets
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('report')}
          className={`px-4 py-2.5 text-xs font-bold transition-all flex items-center gap-2 border-b-2 cursor-pointer ${
            activeTab === 'report'
              ? 'border-b-indigo-600 text-indigo-600 dark:text-indigo-400 font-black'
              : 'border-b-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
          }`}
        >
          <BarChart3 className="w-3.5 h-3.5" /> Expense Report
        </button>
      </div>

      {/* --- TAB 1: OVERVIEW & LEDGER --- */}
      {activeTab === 'overview' && (
        <>
          {/* Budget Bars Grid */}
          <div className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-450">Category Budgets Allocation</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {categoryStats.map((cat) => {
                const color = cat.pct >= 90 ? 'bg-rose-500' : cat.pct >= 75 ? 'bg-amber-500' : 'bg-indigo-600';

                return (
                  <Card key={cat.id}>
                    <CardContent className="p-4 space-y-2">
                      <div className="flex justify-between items-center text-xs">
                        <span className="font-bold text-slate-800 dark:text-slate-200">{cat.name}</span>
                        <span className="font-black text-indigo-600 dark:text-indigo-400">{cat.pct}% used</span>
                      </div>

                      <div className="w-full bg-slate-100 dark:bg-slate-800 h-2 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${color}`}
                          style={{ width: `${cat.pct}%` }}
                        />
                      </div>

                      <div className="flex justify-between items-center text-[10px] text-slate-400 font-semibold">
                        <span>Spent: {formatPKR(cat.spent)}</span>
                        <span>Budget limit: {formatPKR(cat.budget)}</span>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </div>

          {/* Main Table */}
          <div className="space-y-3 pt-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-450">Expenses Ledger</h3>
            <Table
              columns={columns}
              data={paginated}
              sortColumn={sortColumn}
              sortDirection={sortDirection}
              onSort={handleSort}
              pagination
              totalItems={totalItems}
              itemsPerPage={itemsPerPage}
              currentPage={currentPage}
              onPageChange={setCurrentPage}
              emptyMessage="No expense transactions posted to ledger."
            />
          </div>
        </>
      )}

      {/* --- TAB 2: EXPENSE REPORT --- */}
      {activeTab === 'report' && (
        <div className="space-y-5">
          {/* Filter Bar */}
          <Card className="no-print border-slate-200/80 shadow-sm bg-white dark:bg-slate-900">
            <CardContent className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1">
                  <Calendar className="w-3 h-3" /> From Date
                </label>
                <Input
                  type="date"
                  value={reportFromDate}
                  onChange={(e) => setReportFromDate(e.target.value)}
                  className="h-9 text-xs"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1">
                  <Calendar className="w-3 h-3" /> To Date
                </label>
                <Input
                  type="date"
                  value={reportToDate}
                  onChange={(e) => setReportToDate(e.target.value)}
                  className="h-9 text-xs"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1">
                  <Filter className="w-3 h-3" /> Category
                </label>
                <Select
                  value={reportCategory}
                  onChange={(e) => setReportCategory(e.target.value)}
                  className="h-9 text-xs bg-white dark:bg-slate-900"
                >
                  <option value="ALL">All Categories</option>
                  {EXPENSE_CATEGORIES.map((cat) => (
                    <option key={cat.id} value={cat.name}>{cat.name}</option>
                  ))}
                </Select>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Branch</label>
                <Select
                  value={reportBranch}
                  onChange={(e) => setReportBranch(e.target.value)}
                  className="h-9 text-xs bg-white dark:bg-slate-900"
                >
                  <option value="ALL">All Branches</option>
                  <option value="Karachi HQ">Karachi HQ</option>
                  <option value="Lahore Branch">Lahore Branch</option>
                </Select>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Status</label>
                <Select
                  value={reportStatus}
                  onChange={(e) => setReportStatus(e.target.value)}
                  className="h-9 text-xs bg-white dark:bg-slate-900"
                >
                  <option value="ALL">All Statuses</option>
                  <option value="Paid">Paid</option>
                  <option value="Pending">Pending</option>
                </Select>
              </div>
            </CardContent>
          </Card>

          {/* Summary KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Card className="border-t-2 border-t-rose-500">
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-[10px] font-bold uppercase text-rose-600 tracking-wider">Paid Expenses</p>
                  <h4 className="text-base font-black text-slate-900 dark:text-white mt-0.5">
                    {formatPKR(reportSummary.paidTotal)}
                  </h4>
                </div>
                <CheckCircle2 className="w-5 h-5 text-rose-500" />
              </CardContent>
            </Card>

            <Card className="border-t-2 border-t-amber-500">
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-[10px] font-bold uppercase text-amber-600 tracking-wider">Pending / Accrued</p>
                  <h4 className="text-base font-black text-slate-900 dark:text-white mt-0.5">
                    {formatPKR(reportSummary.pendingTotal)}
                  </h4>
                </div>
                <Clock className="w-5 h-5 text-amber-500" />
              </CardContent>
            </Card>

            <Card className="border-t-2 border-t-indigo-600">
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-[10px] font-bold uppercase text-indigo-600 tracking-wider">Total Vouchers</p>
                  <h4 className="text-base font-black text-slate-900 dark:text-white mt-0.5">
                    {reportSummary.count} ({formatPKR(reportSummary.totalAll)})
                  </h4>
                </div>
                <Receipt className="w-5 h-5 text-indigo-600" />
              </CardContent>
            </Card>

            <Card className="border-t-2 border-t-emerald-500">
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-[10px] font-bold uppercase text-emerald-600 tracking-wider">Budget Used</p>
                  <h4 className="text-base font-black text-slate-900 dark:text-white mt-0.5">
                    {reportSummary.utilizationPct}% of {formatPKR(reportSummary.totalBudget)}
                  </h4>
                </div>
                <BarChart3 className="w-5 h-5 text-emerald-500" />
              </CardContent>
            </Card>
          </div>

          {/* Category Breakdown Table */}
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 overflow-hidden shadow-sm">
            <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 bg-slate-50/40">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Category-wise Expense vs Budget Breakdown
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="p-3 font-bold">Category</th>
                    <th className="p-3 font-bold text-right">Budget</th>
                    <th className="p-3 font-bold text-right">Paid Spent</th>
                    <th className="p-3 font-bold text-right">Pending</th>
                    <th className="p-3 font-bold text-right">Remaining Budget</th>
                    <th className="p-3 font-bold text-right">Utilization</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {reportCategoryBreakdown.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                      <td className="p-3 font-bold text-slate-800 dark:text-slate-200">{item.name}</td>
                      <td className="p-3 text-right font-semibold">{formatPKR(item.budget)}</td>
                      <td className="p-3 text-right font-black text-rose-600">{formatPKR(item.spent)}</td>
                      <td className="p-3 text-right font-semibold text-amber-600">{formatPKR(item.pending)}</td>
                      <td className={`p-3 text-right font-bold ${item.remaining < 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                        {formatPKR(item.remaining)}
                      </td>
                      <td className="p-3 text-right font-black text-indigo-600">{item.pct}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Filtered Expense Entries */}
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 overflow-hidden shadow-sm">
            <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 bg-slate-50/40 flex justify-between items-center">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Filtered Expense Statement ({filteredReportExpenses.length} records)
              </h3>
              <span className="text-[11px] text-slate-400 font-semibold">
                Overall Paid: {formatPKR(totalSpentPaid)} | Pending: {formatPKR(totalPending)}
              </span>
            </div>
            <Table
              columns={reportColumns}
              data={filteredReportExpenses}
              emptyMessage="No expenses match the selected report filters."
            />
          </div>
        </div>
      )}

      {/* MINIMAL ENTERPRISE EXPENSE MODAL */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        size="lg"
      >
        <div className="bg-white dark:bg-slate-900 rounded-xl overflow-hidden shadow-xl border border-slate-200/80 dark:border-slate-800">
          <div className="px-6 py-4 border-b border-slate-150 dark:border-slate-800 flex justify-between items-center bg-slate-50/50 dark:bg-slate-900/50">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 tracking-tight">
                Record Expense Voucher
              </h2>
              <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5">Add a single operational or general accounting entry.</p>
            </div>
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition-colors p-1"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={handleFormSubmit} className="p-6 space-y-4">
            <div className="space-y-1">
              <label className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                Expense Title
              </label>
              <Input
                placeholder="e.g. LESCO Electricity Bill May"
                required
                value={formData.title}
                onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                className="w-full h-10 border-slate-200 focus:border-indigo-500 focus:ring-0 rounded-lg text-sm transition-colors"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  Expense Category
                </label>
                <Select
                  value={formData.category}
                  onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                  className="w-full h-10 border-slate-200 focus:border-indigo-500 focus:ring-0 rounded-lg text-sm bg-white dark:bg-slate-900 transition-colors"
                >
                  {EXPENSE_CATEGORIES.map((cat) => (
                    <option key={cat.id} value={cat.name}>
                      {cat.name}
                    </option>
                  ))}
                </Select>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  Amount (PKR)
                </label>
                <Input
                  type="number"
                  placeholder="0"
                  required
                  value={formData.amount}
                  onChange={(e) => setFormData({ ...formData, amount: e.target.value })}
                  className="w-full h-10 border-slate-200 focus:border-indigo-500 focus:ring-0 rounded-lg text-sm font-medium transition-colors"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  Billing Date
                </label>
                <Input
                  type="date"
                  value={formData.date}
                  onChange={(e) => setFormData({ ...formData, date: e.target.value })}
                  className="w-full h-10 border-slate-200 focus:border-indigo-500 focus:ring-0 rounded-lg text-sm transition-colors"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  Payment Status
                </label>
                <Select
                  value={formData.status}
                  onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                  className="w-full h-10 border-slate-200 focus:border-indigo-500 focus:ring-0 rounded-lg text-sm bg-white dark:bg-slate-900 transition-colors"
                >
                  <option value="Paid">Paid Immediately</option>
                  <option value="Pending">Pending / Accrued liability</option>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  Method (If Paid)
                </label>
                <Select
                  value={formData.paymentMethod}
                  onChange={(e) => setFormData({ ...formData, paymentMethod: e.target.value })}
                  className="w-full h-10 border-slate-200 focus:border-indigo-500 focus:ring-0 rounded-lg text-sm bg-white dark:bg-slate-900 transition-colors"
                >
                  <option value="Cash">Cash in Hand (ACC01)</option>
                  <option value="Card">HBL Current Account (ACC02)</option>
                  <option value="EasyPaisa">Meezan Business Account (ACC03)</option>
                </Select>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  Charge to Branch
                </label>
                <Select
                  value={formData.branch}
                  onChange={(e) => setFormData({ ...formData, branch: e.target.value })}
                  className="w-full h-10 border-slate-200 focus:border-indigo-500 focus:ring-0 rounded-lg text-sm bg-white dark:bg-slate-900 transition-colors"
                >
                  <option value="Karachi HQ">Karachi HQ Showroom</option>
                  <option value="Lahore Branch">Lahore Branch Outlet</option>
                </Select>
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                Remarks / Description
              </label>
              <Input
                placeholder="Commercial meter bill receipt code, generator fuel liters etc."
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                className="w-full h-10 border-slate-200 focus:border-indigo-500 focus:ring-0 rounded-lg text-sm transition-colors"
              />
            </div>

            <div className="flex justify-end gap-2.5 pt-4 border-t border-slate-100 dark:border-slate-800 mt-2">
              <Button
                variant="outline"
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg text-xs h-9 text-slate-600 hover:bg-slate-50 border-slate-200"
              >
                Cancel
              </Button>
              <Button
                variant="primary"
                type="submit"
                className="rounded-lg text-xs h-9 bg-indigo-600 hover:bg-indigo-700"
              >
                Post Expense voucher
              </Button>
            </div>
          </form>
        </div>
      </Modal>

      {/* CONFIRM DELETE */}
      <ConfirmDialog
        isOpen={deleteConfirmOpen}
        onClose={() => setDeleteConfirmOpen(false)}
        onConfirm={handleConfirmDelete}
        title="Remove Expense Voucher"
        description="Are you sure you want to delete this expense? This action will restore balance calculations."
      />
    </div>
  );
}

export default Expenses;