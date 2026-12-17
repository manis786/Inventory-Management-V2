import React, { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import { Scale, RefreshCw, Printer, CheckCircle2, AlertCircle } from 'lucide-react';

const API_BASE_URL =
  import.meta.env.VITE_API_URL ||
  import.meta.env.VITE_API_BASE_URL ||
  'http://localhost:5000/api';

const getAuthHeaders = () => {
  const token = localStorage.getItem('token');
  if (!token) return {};
  const cleanToken = String(token).replace(/^Bearer\s+/i, '').trim();
  if (!cleanToken || cleanToken === 'null' || cleanToken === 'undefined') return {};
  return { Authorization: `Bearer ${cleanToken}` };
};

const formatMoney = (val) => {
  if (val === null || val === undefined || Number.isNaN(Number(val))) return '';
  const num = Number(val);
  const absFormatted = Math.abs(num).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
  return num < 0 ? `(Rs ${absFormatted})` : `Rs ${absFormatted}`;
};

const isZeroAmount = (val) => {
  if (val === null || val === undefined || Number.isNaN(Number(val))) return false;
  return Math.abs(Number(val)) < 0.005;
};

const StatementSection = ({ title, rows = [], total = 0, isFinalTotal = false }) => {
  const visibleRows = (rows || []).filter((row) => {
    if (row.rowType === 'HEADER') return true;
    return !isZeroAmount(row.amount);
  });

  if (isZeroAmount(total) && visibleRows.every((r) => r.rowType === 'HEADER')) {
    return null;
  }

  return (
    <div className="mb-6">
      <div className="px-4 py-2 bg-slate-100/90 border-y border-slate-200 font-extrabold text-xs uppercase tracking-wider text-slate-800">
        {title}
      </div>

      <div className="divide-y divide-slate-100">
        {visibleRows.map((row, idx) => {
          const isHeader = row.rowType === 'HEADER';
          const isSubtotal = row.rowType === 'SUBTOTAL';

          if (isHeader) {
            const nextRow = visibleRows[idx + 1];
            const nextIsSubtotalOfSame =
              nextRow && nextRow.rowType === 'SUBTOTAL' && nextRow.headerId === row._id;
            const nextIsHeaderOrEnd = !nextRow || nextRow.rowType === 'HEADER';
            if (nextIsSubtotalOfSame || nextIsHeaderOrEnd) {
              return null;
            }
          }

          return (
            <div
              key={row._id}
              className={`flex items-center justify-between py-2.5 px-4 text-sm ${
                isHeader
                  ? 'font-bold text-slate-800 bg-slate-50/50'
                  : isSubtotal
                  ? 'font-bold text-slate-900 bg-slate-50/80'
                  : 'text-slate-700 hover:bg-slate-50/60'
              }`}
              style={{
                paddingLeft: `${16 + (row.depth || 0) * 18}px`
              }}
            >
              <span className="pr-4">{row.name}</span>
              <span
                className={`tabular-nums whitespace-nowrap ${
                  isSubtotal ? 'border-t border-slate-400 pt-1 font-extrabold' : 'font-medium'
                }`}
              >
                {isHeader ? '' : formatMoney(row.amount)}
              </span>
            </div>
          );
        })}
      </div>

      <div
        className={`flex items-center justify-between py-3 px-4 text-sm font-black text-slate-900 ${
          isFinalTotal
            ? 'border-t-2 border-b-4 border-double border-slate-900 bg-slate-50'
            : 'border-t border-slate-300 bg-slate-50/70'
        }`}
      >
        <span>Total {title}</span>
        <span className="tabular-nums">{formatMoney(total)}</span>
      </div>
    </div>
  );
};

export const BalanceSheet = () => {
  const [asOfDate, setAsOfDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [report, setReport] = useState({
    assets: { rows: [], total: 0 },
    liabilities: { rows: [], total: 0 },
    equity: { rows: [], total: 0 },
    netProfit: 0,
    totalLiabilitiesAndEquity: 0,
    difference: 0,
    isBalanced: true
  });

  const fetchBalanceSheet = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const res = await axios.get(`${API_BASE_URL}/reports/balance-sheet`, {
        params: { asOfDate, hideZero: true },
        headers: getAuthHeaders()
      });
      if (res.data?.success && res.data?.data) {
        setReport(res.data.data);
      }
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Failed to load Balance Sheet.');
    } finally {
      setLoading(false);
    }
  }, [asOfDate]);

  useEffect(() => {
    fetchBalanceSheet();
  }, [fetchBalanceSheet]);

  return (
    <div className="p-6 md:p-8 bg-slate-50 min-h-screen font-sans">
      <div className="max-w-5xl mx-auto">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
          <div className="flex items-center gap-3">
            <div className="p-3 rounded-2xl bg-indigo-600 text-white">
              <Scale size={22} />
            </div>
            <div>
              <h1 className="text-2xl font-black text-slate-800">Balance Sheet</h1>
              <p className="text-slate-500 text-xs">
                As of {asOfDate}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 bg-white p-3 rounded-2xl border border-slate-200/80 shadow-sm">
            <label className="text-xs font-semibold text-slate-600 flex items-center gap-2">
              As of Date:
              <input
                type="date"
                value={asOfDate}
                onChange={(e) => setAsOfDate(e.target.value)}
                className="border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-800"
              />
            </label>

            <button
              onClick={fetchBalanceSheet}
              disabled={loading}
              className="flex items-center gap-1.5 bg-indigo-600 text-white px-3.5 py-1.5 rounded-xl text-xs font-bold hover:bg-indigo-700 disabled:opacity-60 cursor-pointer"
            >
              <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
              Refresh
            </button>

            <button
              onClick={() => window.print()}
              className="flex items-center gap-1.5 bg-slate-800 text-white px-3.5 py-1.5 rounded-xl text-xs font-bold hover:bg-slate-900 cursor-pointer"
            >
              <Printer size={14} />
              Print
            </button>
          </div>
        </div>

        {error && (
          <div className="mb-5 p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-sm font-medium">
            {error}
          </div>
        )}

        <div
          className={`mb-6 p-3.5 rounded-xl border flex flex-wrap items-center justify-between gap-3 text-xs font-bold ${
            report.isBalanced
              ? 'bg-emerald-50/80 border-emerald-200 text-emerald-900'
              : 'bg-amber-50 border-amber-200 text-amber-900'
          }`}
        >
          <div className="flex items-center gap-2">
            {report.isBalanced ? (
              <>
                <CheckCircle2 size={16} className="text-emerald-600" />
                <span>Balanced</span>
              </>
            ) : (
              <>
                <AlertCircle size={16} className="text-amber-600" />
                <span>Difference: {formatMoney(report.difference)}</span>
              </>
            )}
          </div>
          <div className="flex items-center gap-5 tabular-nums">
            <span>Assets: {formatMoney(report.assets.total)}</span>
            <span>Liabilities & Equity: {formatMoney(report.totalLiabilitiesAndEquity)}</span>
          </div>
        </div>

        <div className="bg-white rounded-2xl shadow-sm border border-slate-200/80 p-6">
          <div className="text-center border-b border-slate-200 pb-4 mb-6">
            <h2 className="text-lg font-black text-slate-900 uppercase tracking-wide">
              Statement of Financial Position
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">As of {asOfDate}</p>
          </div>

          <StatementSection
            title="Assets"
            rows={report.assets.rows}
            total={report.assets.total}
            isFinalTotal={true}
          />

          <StatementSection
            title="Liabilities"
            rows={report.liabilities.rows}
            total={report.liabilities.total}
          />

          <StatementSection
            title="Equity"
            rows={report.equity.rows}
            total={report.equity.total}
          />

          {!isZeroAmount(report.netProfit) && (
            <div className="flex items-center justify-between py-2.5 px-4 text-sm font-semibold text-slate-800 border-t border-slate-200">
              <span>Net Profit / (Loss)</span>
              <span className="tabular-nums">{formatMoney(report.netProfit)}</span>
            </div>
          )}

          <div className="flex items-center justify-between py-3.5 px-4 mt-2 text-base font-black text-slate-900 border-t-2 border-b-4 border-double border-slate-900 bg-slate-50">
            <span>Total Liabilities and Equity</span>
            <span className="tabular-nums">{formatMoney(report.totalLiabilitiesAndEquity)}</span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default BalanceSheet;