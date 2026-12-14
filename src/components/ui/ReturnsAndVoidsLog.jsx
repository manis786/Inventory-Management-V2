import React, { useState, useEffect, useMemo } from 'react';
import axios from 'axios';
import { API_BASE_URL } from '../../config/api';
import { useApp } from '../../context/AppContext';
import { Card, CardContent } from './Card';
import { Input } from './Input';
import { Table } from './Table';
import { formatPKR, formatDate } from '../../data/store';
import {
  FileX,
  Calendar,
  AlertTriangle,
  RotateCcw
} from 'lucide-react';

export function ReturnsAndVoidsLog({
  startDate: externalStartDate,
  endDate: externalEndDate
}) {
  const { transactions = [] } = useApp();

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
  const [filterType, setFilterType] = useState('ALL');
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (externalStartDate) setFromDate(externalStartDate);
  }, [externalStartDate]);

  useEffect(() => {
    if (externalEndDate) setToDate(externalEndDate);
  }, [externalEndDate]);

  const buildLocalLog = () => {
    return (transactions || [])
      .filter((txn) => {
        const d = (txn.date || txn.createdAt || today).toString().split('T')[0];
        if (fromDate && d < fromDate) return false;
        if (toDate && d > toDate) return false;

        const status = String(txn.status || txn.type || '').toUpperCase();
        const isVoidOrReturn =
          status.includes('VOID') ||
          status.includes('CANCEL') ||
          status.includes('RETURN') ||
          status.includes('REFUND') ||
          Boolean(txn.isVoided) ||
          Boolean(txn.isReturned);

        return isVoidOrReturn;
      })
      .map((txn, idx) => {
        const statusUpper = String(txn.status || txn.type || '').toUpperCase();
        const logType =
          statusUpper.includes('VOID') || statusUpper.includes('CANCEL') || txn.isVoided
            ? 'VOID'
            : 'RETURN';

        return {
          id: txn._id || txn.id || `LOG-${idx + 1}`,
          date: (txn.date || txn.createdAt || today).toString().split('T')[0],
          ref: txn.invoiceNo || txn.receiptNo || `REF-${txn._id || txn.id || idx + 1}`,
          logType,
          reason: txn.voidReason || txn.returnReason || txn.reason || 'Recorded in POS',
          cashier: txn.cashier || txn.createdBy || 'System',
          amount: Number(txn.total ?? txn.amount ?? 0)
        };
      });
  };

  useEffect(() => {
    let active = true;

    const loadLog = async () => {
      setLoading(true);
      try {
        const res = await axios.get(`${API_BASE_URL}/reports/returns-voids`, {
          params: { fromDate, toDate, type: filterType }
        });

        if (!active) return;

        if (res.data?.success && Array.isArray(res.data?.data?.rows)) {
          setRows(res.data.data.rows);
        } else {
          setRows(buildLocalLog());
        }
      } catch (err) {
        if (!active) return;
        setRows(buildLocalLog());
      } finally {
        if (active) setLoading(false);
      }
    };

    loadLog();
    return () => {
      active = false;
    };
  }, [fromDate, toDate, filterType, transactions]);

  const filteredRows = useMemo(() => {
    if (filterType === 'ALL') return rows;
    return rows.filter((r) => String(r.logType || '').toUpperCase() === filterType);
  }, [rows, filterType]);

  const summary = useMemo(() => {
    const voidRows = filteredRows.filter((r) => r.logType === 'VOID');
    const returnRows = filteredRows.filter((r) => r.logType !== 'VOID');
    const voidAmount = voidRows.reduce((s, r) => s + Number(r.amount || 0), 0);
    const returnAmount = returnRows.reduce((s, r) => s + Number(r.amount || 0), 0);
    return {
      totalCount: filteredRows.length,
      voidCount: voidRows.length,
      returnCount: returnRows.length,
      totalAmount: voidAmount + returnAmount
    };
  }, [filteredRows]);

  const columns = [
    {
      key: 'date',
      label: 'Date',
      className: 'text-xs text-slate-500',
      render: (row) => formatDate(row.date)
    },
    {
      key: 'ref',
      label: 'Invoice / Ref',
      className: 'font-mono text-xs text-slate-500',
      render: (row) => row.ref || '-'
    },
    {
      key: 'logType',
      label: 'Type',
      render: (row) => (
        <span
          className={`text-[11px] font-bold px-2 py-0.5 rounded ${
            row.logType === 'VOID'
              ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/40'
              : 'bg-amber-50 text-amber-700 dark:bg-amber-950/40'
          }`}
        >
          {row.logType || 'RETURN'}
        </span>
      )
    },
    {
      key: 'reason',
      label: 'Reason / Notes',
      render: (row) => (
        <span className="text-xs font-medium text-slate-700 dark:text-slate-200">
          {row.reason || '-'}
        </span>
      )
    },
    {
      key: 'cashier',
      label: 'User',
      className: 'text-xs text-slate-500',
      render: (row) => row.cashier || 'System'
    },
    {
      key: 'amount',
      label: 'Amount',
      className: 'text-right text-xs font-black text-rose-600',
      render: (row) => formatPKR(row.amount || 0)
    }
  ];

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

          <div className="space-y-1">
            <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
              Entry Type
            </label>
            <select
              value={filterType}
              onChange={(e) => setFilterType(e.target.value)}
              className="w-full h-10 px-3 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-700 dark:text-slate-200"
            >
              <option value="ALL">All (Returns &amp; Voids)</option>
              <option value="RETURN">Returns Only</option>
              <option value="VOID">Voids Only</option>
            </select>
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="border-t-2 border-t-amber-500">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-amber-600">
                Returns Count
              </p>
              <h4 className="text-base font-black text-amber-700 mt-0.5">
                {summary.returnCount}
              </h4>
            </div>
            <RotateCcw className="w-5 h-5 text-amber-500" />
          </CardContent>
        </Card>

        <Card className="border-t-2 border-t-rose-500">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-rose-600">
                Voids Count
              </p>
              <h4 className="text-base font-black text-rose-600 mt-0.5">
                {summary.voidCount}
              </h4>
            </div>
            <AlertTriangle className="w-5 h-5 text-rose-500" />
          </CardContent>
        </Card>

        <Card className="border-t-2 border-t-indigo-600">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-indigo-600">
                Total Adjusted Value
              </p>
              <h4 className="text-base font-black text-indigo-700 mt-0.5">
                {formatPKR(summary.totalAmount)}
              </h4>
            </div>
            <FileX className="w-5 h-5 text-indigo-600" />
          </CardContent>
        </Card>
      </div>

      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 overflow-hidden shadow-sm">
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50/40">
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            Returns &amp; Voids Log
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            {loading
              ? 'Loading returns & voids log...'
              : `Period from ${formatDate(fromDate)} to ${formatDate(toDate)}`}
          </p>
        </div>

        <Table
          columns={columns}
          data={filteredRows}
          pagination
          totalItems={filteredRows.length}
          itemsPerPage={12}
          currentPage={1}
          onPageChange={() => {}}
          emptyMessage="No returns or voids logged for this period."
        />
      </div>
    </div>
  );
}

export default ReturnsAndVoidsLog;