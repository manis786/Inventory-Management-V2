import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { API_BASE_URL } from '../../config/api';
import { Card, CardContent } from './Card';
import { Input } from './Input';
import { formatPKR, formatDate } from '../../data/store';
import {
  TrendingUp,
  TrendingDown,
  DollarSign,
  Calculator,
  Calendar
} from 'lucide-react';

export function ProfitAndLoss({
  startDate: externalStartDate,
  endDate: externalEndDate
}) {
  const today = new Date().toISOString().split('T')[0];
  const firstDayOfMonth = new Date(
    new Date().getFullYear(),
    new Date().getMonth(),
    1
  )
    .toISOString()
    .split('T')[0];

  const [fromDate, setFromDate] = useState(externalStartDate || firstDayOfMonth);
  const [toDate, setToDate] = useState(externalEndDate || today);
  const [hideZero, setHideZero] = useState(true);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (externalStartDate) setFromDate(externalStartDate);
  }, [externalStartDate]);

  useEffect(() => {
    if (externalEndDate) setToDate(externalEndDate);
  }, [externalEndDate]);

  const [plData, setPlData] = useState({
    revenue: { rows: [], total: 0 },
    cogs: { rows: [], total: 0 },
    grossProfit: 0,
    operatingExpenses: { rows: [], total: 0 },
    netProfit: 0
  });

  const fetchProfitAndLoss = async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await axios.get(`${API_BASE_URL}/reports/profitAndloss`, {
        params: {
          fromDate,
          toDate,
          hideZero
        }
      });

      if (res.data?.success && res.data?.data) {
        const d = res.data.data;
        const revTotal = Number(d.revenue?.total || 0);
        const cogsTotal = Number(d.cogs?.total || 0);
        const opexTotal = Number(d.operatingExpenses?.total || 0);
        const gross =
          d.grossProfit !== undefined ? Number(d.grossProfit) : revTotal - cogsTotal;
        const net =
          d.netProfit !== undefined ? Number(d.netProfit) : gross - opexTotal;

        setPlData({
          revenue: {
            rows: Array.isArray(d.revenue?.rows) ? d.revenue.rows : [],
            total: revTotal
          },
          cogs: {
            rows: Array.isArray(d.cogs?.rows) ? d.cogs.rows : [],
            total: cogsTotal
          },
          grossProfit: gross,
          operatingExpenses: {
            rows: Array.isArray(d.operatingExpenses?.rows)
              ? d.operatingExpenses.rows
              : [],
            total: opexTotal
          },
          netProfit: net
        });
      } else {
        setErrorMsg(res.data?.message || 'Unable to load Profit & Loss statement.');
      }
    } catch (err) {
      setErrorMsg(
        err.response?.data?.message ||
          err.message ||
          'Failed to fetch Profit & Loss data.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProfitAndLoss();
  }, [fromDate, toDate, hideZero]);

  const renderSectionRows = (rows, amountClass) => {
    const filteredRows = hideZero
      ? (rows || []).filter(
          (row) => row.rowType === 'HEADER' || Number(row.amount || 0) !== 0
        )
      : rows || [];

    if (!filteredRows || filteredRows.length === 0) {
      return (
        <div className="text-xs text-slate-400 italic py-2 px-3">
          No entries recorded in this section for the selected period.
        </div>
      );
    }

    return filteredRows.map((row) => {
      const isHeader = row.rowType === 'HEADER';
      const isSubtotal = row.rowType === 'SUBTOTAL';
      const indentClass =
        row.depth === 2 ? 'pl-8' : row.depth === 1 ? 'pl-5' : 'pl-3';

      if (isHeader) {
        return (
          <div
            key={row._id}
            className={`flex justify-between items-center text-xs py-1.5 pr-3 ${indentClass} font-bold text-slate-800 dark:text-slate-200 bg-slate-50/80 dark:bg-slate-800/40 rounded`}
          >
            <span>
              {row.code && (
                <span className="font-mono text-slate-400 mr-2">{row.code}</span>
              )}
              {row.name}
            </span>
          </div>
        );
      }

      if (isSubtotal) {
        return (
          <div
            key={row._id}
            className={`flex justify-between items-center text-xs py-1.5 pr-3 ${indentClass} font-bold text-slate-800 dark:text-slate-200 border-t border-slate-100 dark:border-slate-800`}
          >
            <span>{row.name}</span>
            <span className={amountClass}>{formatPKR(row.amount || 0)}</span>
          </div>
        );
      }

      return (
        <div
          key={row._id || row.code}
          className={`flex justify-between items-center text-xs py-1.5 pr-3 ${indentClass} rounded hover:bg-slate-50 dark:hover:bg-slate-800/40`}
        >
          <span className="font-medium text-slate-700 dark:text-slate-300">
            {row.code && (
              <span className="font-mono text-slate-400 mr-2">{row.code}</span>
            )}
            {row.name}
          </span>
          <span className={`font-semibold ${amountClass}`}>
            {formatPKR(row.amount || 0)}
          </span>
        </div>
      );
    });
  };

  const totalExpenses =
    Number(plData.cogs?.total || 0) + Number(plData.operatingExpenses?.total || 0);

  return (
    <div className="space-y-6">
      <Card className="no-print border-slate-200/80 shadow-sm bg-white dark:bg-slate-900">
        <CardContent className="p-4 grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
          <div className="space-y-1">
            <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1">
              <Calendar className="w-3 h-3" /> From Date
            </label>
            <Input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="h-10 text-xs border-slate-200"
            />
          </div>

          <div className="space-y-1">
            <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1">
              <Calendar className="w-3 h-3" /> To Date
            </label>
            <Input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="h-10 text-xs border-slate-200"
            />
          </div>

          <div className="h-10 flex items-center justify-between px-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Hide Zero Accounts
            </span>
            <input
              type="checkbox"
              checked={hideZero}
              onChange={(e) => setHideZero(e.target.checked)}
              className="w-4 h-4 accent-indigo-600 cursor-pointer"
            />
          </div>
        </CardContent>
      </Card>

      {errorMsg && (
        <div className="p-3.5 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 text-xs font-semibold">
          {errorMsg}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="border-t-2 border-t-emerald-500 bg-emerald-50/10 dark:bg-emerald-950/20">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-600">
                Total Revenue
              </p>
              <h4 className="text-base font-black text-emerald-600 dark:text-emerald-400 mt-0.5">
                {formatPKR(plData.revenue?.total || 0)}
              </h4>
            </div>
            <TrendingUp className="w-5 h-5 text-emerald-500" />
          </CardContent>
        </Card>

        <Card className="border-t-2 border-t-amber-500 bg-amber-50/10 dark:bg-amber-950/20">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-amber-600">
                Gross Profit
              </p>
              <h4
                className={`text-base font-black mt-0.5 ${
                  (plData.grossProfit || 0) >= 0
                    ? 'text-amber-700 dark:text-amber-300'
                    : 'text-rose-600'
                }`}
              >
                {formatPKR(plData.grossProfit || 0)}
              </h4>
            </div>
            <Calculator className="w-5 h-5 text-amber-500" />
          </CardContent>
        </Card>

        <Card className="border-t-2 border-t-rose-500 bg-rose-50/10 dark:bg-rose-950/20">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-rose-600">
                Total Expenses (COGS + OPEX)
              </p>
              <h4 className="text-base font-black text-rose-600 dark:text-rose-400 mt-0.5">
                {formatPKR(totalExpenses)}
              </h4>
            </div>
            <TrendingDown className="w-5 h-5 text-rose-500" />
          </CardContent>
        </Card>

        <Card
          className={`border-t-2 ${
            (plData.netProfit || 0) >= 0
              ? 'border-t-indigo-600 bg-indigo-50/10'
              : 'border-t-rose-600 bg-rose-50/10'
          } dark:bg-slate-900/40`}
        >
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                Net Profit / Loss
              </p>
              <h4
                className={`text-base font-black mt-0.5 ${
                  (plData.netProfit || 0) >= 0
                    ? 'text-indigo-700 dark:text-indigo-300'
                    : 'text-rose-600'
                }`}
              >
                {formatPKR(plData.netProfit || 0)}
              </h4>
            </div>
            <DollarSign className="w-5 h-5 text-indigo-600" />
          </CardContent>
        </Card>
      </div>

      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 overflow-hidden shadow-sm">
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50/40 flex justify-between items-center">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Profit &amp; Loss Statement
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              {loading
                ? 'Loading statement...'
                : `Period from ${formatDate(fromDate)} to ${formatDate(toDate)}`}
            </p>
          </div>
          <span
            className={`text-xs font-black px-2.5 py-1 rounded ${
              (plData.netProfit || 0) >= 0
                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/30'
                : 'bg-rose-50 text-rose-700'
            }`}
          >
            {(plData.netProfit || 0) >= 0 ? 'NET PROFIT' : 'NET LOSS'}
          </span>
        </div>

        <div className="p-5 space-y-6">
          <div>
            <h4 className="text-xs font-black uppercase tracking-wider text-emerald-600 border-b border-emerald-100 dark:border-emerald-950/40 pb-2 mb-3 flex items-center justify-between">
              <span>1. Revenue</span>
              <span>{formatPKR(plData.revenue?.total || 0)}</span>
            </h4>
            <div className="space-y-1">
              {renderSectionRows(plData.revenue?.rows, 'text-emerald-600')}
            </div>
          </div>

          <div>
            <h4 className="text-xs font-black uppercase tracking-wider text-amber-700 dark:text-amber-400 border-b border-amber-100 dark:border-amber-950/40 pb-2 mb-3 flex items-center justify-between">
              <span>2. Cost of Goods Sold (COGS)</span>
              <span>{formatPKR(plData.cogs?.total || 0)}</span>
            </h4>
            <div className="space-y-1">
              {renderSectionRows(plData.cogs?.rows, 'text-amber-700 dark:text-amber-400')}
            </div>
          </div>

          <div className="py-3 px-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700 flex justify-between items-center">
            <span className="text-xs font-black text-slate-800 dark:text-slate-100 uppercase tracking-wider">
              Gross Profit (Revenue - COGS)
            </span>
            <span
              className={`text-sm font-black ${
                (plData.grossProfit || 0) >= 0
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-rose-600'
              }`}
            >
              {formatPKR(plData.grossProfit || 0)}
            </span>
          </div>

          <div>
            <h4 className="text-xs font-black uppercase tracking-wider text-rose-600 border-b border-rose-100 dark:border-rose-950/40 pb-2 mb-3 flex items-center justify-between">
              <span>3. Operating Expenses</span>
              <span>{formatPKR(plData.operatingExpenses?.total || 0)}</span>
            </h4>
            <div className="space-y-1">
              {renderSectionRows(
                plData.operatingExpenses?.rows,
                'text-rose-600'
              )}
            </div>
          </div>

          <div className="pt-4 border-t-2 border-slate-200 dark:border-slate-800 flex justify-between items-center px-3">
            <span className="text-sm font-black text-slate-900 dark:text-white uppercase tracking-wider">
              Net Profit / Loss (Gross Profit - Operating Expenses)
            </span>
            <span
              className={`text-base font-black ${
                (plData.netProfit || 0) >= 0
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-rose-600'
              }`}
            >
              {formatPKR(plData.netProfit || 0)}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

export default ProfitAndLoss;
