import React, { useState, useEffect, useMemo } from 'react';
import axios from 'axios';
import { API_BASE_URL } from '../../config/api';
import { useApp } from '../../context/AppContext';
import { Card, CardContent } from './Card';
import { Input } from './Input';
import { Table } from './Table';
import { formatPKR, formatDate } from '../../data/store';
import {
  Coins,
  Calendar,
  ArrowUpRight,
  ArrowDownRight,
  Wallet
} from 'lucide-react';

export function DailyCashRegister({
  startDate: externalStartDate,
  endDate: externalEndDate
}) {
  const { transactions = [], expenses = [] } = useApp();

  const today = new Date().toISOString().split('T')[0];
  const [reportDate, setReportDate] = useState(
    externalEndDate || externalStartDate || today
  );
  const [openingCash, setOpeningCash] = useState(0);
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    const nextDate = externalEndDate || externalStartDate;
    if (nextDate) setReportDate(nextDate);
  }, [externalStartDate, externalEndDate]);

  const buildLocalRegister = () => {
    const dayTxns = (transactions || []).filter((t) => {
      const d = (t.date || t.createdAt || today).toString().split('T')[0];
      return d === reportDate && (t.paymentMethod === 'Cash' || !t.paymentMethod);
    });

    const dayExps = (expenses || []).filter((e) => {
      const d = (e.date || e.createdAt || today).toString().split('T')[0];
      return d === reportDate;
    });

    const combined = [
      ...dayTxns.map((t, idx) => ({
        id: t._id || t.id || `CASH-IN-${idx + 1}`,
        time: t.time || formatDate(t.date || reportDate),
        ref: t.invoiceNo || t.receiptNo || `POS-${t._id || t.id || idx + 1}`,
        description: t.description || `Cash Sale (${t.branch || 'Main'})`,
        type: 'CASH_IN',
        cashIn: Number(t.total ?? t.amount ?? 0),
        cashOut: 0
      })),
      ...dayExps.map((e, idx) => ({
        id: e._id || e.id || `CASH-OUT-${idx + 1}`,
        time: e.time || formatDate(e.date || reportDate),
        ref: e.voucherNo || `EXP-${e._id || e.id || idx + 1}`,
        description: `${e.title || 'Cash Expense'}${e.category ? ` (${e.category})` : ''}`,
        type: 'CASH_OUT',
        cashIn: 0,
        cashOut: Number(e.amount || 0)
      }))
    ];

    let running = Number(openingCash || 0);
    return combined.map((entry) => {
      running = running + entry.cashIn - entry.cashOut;
      return { ...entry, runningBalance: running };
    });
  };

  useEffect(() => {
    let active = true;

    const loadRegister = async () => {
      setLoading(true);
      setErrorMsg('');
      try {
        const res = await axios.get(
          `${API_BASE_URL}/operations-reports/daily-cash-register`,
          {
            params: { date: reportDate, openingCash }
          }
        );

        if (!active) return;

        if (res.data?.success && Array.isArray(res.data?.data?.rows)) {
          if (res.data.data.openingCash !== undefined) {
            setOpeningCash(Number(res.data.data.openingCash || 0));
          }
          setRows(res.data.data.rows);
        } else {
          setRows(buildLocalRegister());
        }
      } catch (err) {
        if (!active) return;
        setErrorMsg(
          err.response?.data?.message || err.message || 'API error, showing local fallback.'
        );
        setRows(buildLocalRegister());
      } finally {
        if (active) setLoading(false);
      }
    };

    loadRegister();
    return () => {
      active = false;
    };
  }, [reportDate, openingCash, transactions, expenses]);

  const summary = useMemo(() => {
    const totalIn = rows.reduce((sum, r) => sum + Number(r.cashIn || 0), 0);
    const totalOut = rows.reduce((sum, r) => sum + Number(r.cashOut || 0), 0);
    const openAmt = Number(openingCash || 0);
    const closingCash = openAmt + totalIn - totalOut;
    return { openAmt, totalIn, totalOut, closingCash };
  }, [rows, openingCash]);

  const columns = [
    {
      key: 'ref',
      label: 'Ref / Voucher',
      className: 'font-mono text-xs text-slate-500',
      render: (row) => row.ref || row.id
    },
    {
      key: 'description',
      label: 'Particulars / Narration',
      render: (row) => (
        <span className="text-xs font-medium text-slate-700 dark:text-slate-200">
          {row.description}
        </span>
      )
    },
    {
      key: 'cashIn',
      label: 'Cash In (+)',
      className: 'text-right font-semibold text-emerald-600 text-xs',
      render: (row) =>
        Number(row.cashIn || 0) > 0 ? (
          formatPKR(row.cashIn)
        ) : (
          <span className="text-slate-300">-</span>
        )
    },
    {
      key: 'cashOut',
      label: 'Cash Out (-)',
      className: 'text-right font-semibold text-rose-600 text-xs',
      render: (row) =>
        Number(row.cashOut || 0) > 0 ? (
          formatPKR(row.cashOut)
        ) : (
          <span className="text-slate-300">-</span>
        )
    },
    {
      key: 'runningBalance',
      label: 'Running Cash',
      className: 'text-right font-black text-slate-900 dark:text-slate-100 text-xs',
      render: (row) => formatPKR(row.runningBalance ?? 0)
    }
  ];

  return (
    <div className="space-y-6">
      <Card className="no-print border-slate-200/80 shadow-sm bg-white dark:bg-slate-900">
        <CardContent className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
          <div className="space-y-1">
            <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1">
              <Calendar className="w-3 h-3" /> Register Date
            </label>
            <Input
              type="date"
              value={reportDate}
              onChange={(e) => setReportDate(e.target.value)}
              className="h-10 text-xs border-slate-200"
            />
          </div>

          <div className="space-y-1">
            <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1">
              <Wallet className="w-3 h-3" /> Opening Cash Float
            </label>
            <Input
              type="number"
              min="0"
              value={openingCash}
              onChange={(e) => setOpeningCash(Number(e.target.value || 0))}
              className="h-10 text-xs border-slate-200"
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
        <Card className="border-t-2 border-t-slate-400">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Opening Cash
              </p>
              <h4 className="text-base font-black text-slate-800 dark:text-slate-100 mt-0.5">
                {formatPKR(summary.openAmt)}
              </h4>
            </div>
            <Wallet className="w-5 h-5 text-slate-400" />
          </CardContent>
        </Card>

        <Card className="border-t-2 border-t-emerald-500 bg-emerald-50/10 dark:bg-emerald-950/20">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-600">
                Total Cash In
              </p>
              <h4 className="text-base font-black text-emerald-600 dark:text-emerald-400 mt-0.5">
                {formatPKR(summary.totalIn)}
              </h4>
            </div>
            <ArrowUpRight className="w-5 h-5 text-emerald-500" />
          </CardContent>
        </Card>

        <Card className="border-t-2 border-t-rose-500 bg-rose-50/10 dark:bg-rose-950/20">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-rose-600">
                Total Cash Out
              </p>
              <h4 className="text-base font-black text-rose-600 dark:text-rose-400 mt-0.5">
                {formatPKR(summary.totalOut)}
              </h4>
            </div>
            <ArrowDownRight className="w-5 h-5 text-rose-500" />
          </CardContent>
        </Card>

        <Card className="border-t-2 border-t-indigo-600 bg-indigo-50/10 dark:bg-indigo-950/20">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                Closing Drawer Cash
              </p>
              <h4 className="text-base font-black text-indigo-700 dark:text-indigo-300 mt-0.5">
                {formatPKR(summary.closingCash)}
              </h4>
            </div>
            <Coins className="w-5 h-5 text-indigo-600" />
          </CardContent>
        </Card>
      </div>

      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 overflow-hidden shadow-sm">
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50/40 flex justify-between items-center">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Daily Cash Register
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              {loading
                ? 'Loading register...'
                : `Cash movement for ${formatDate(reportDate)}`}
            </p>
          </div>
        </div>

        <Table
          columns={columns}
          data={rows}
          pagination
          totalItems={rows.length}
          itemsPerPage={12}
          currentPage={1}
          onPageChange={() => {}}
          emptyMessage="No cash register entries recorded for this date."
        />
      </div>
    </div>
  );
}

export default DailyCashRegister;