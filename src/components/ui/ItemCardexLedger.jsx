import React, { useState, useEffect, useMemo } from 'react';
import axios from 'axios';
import { API_BASE_URL } from '../../config/api';
import { useApp } from '../../context/AppContext';
import { Card, CardContent } from './Card';
import { Input } from './Input';
import { Table } from './Table';
import { formatDate } from '../../data/store';
import {
  History,
  Calendar,
  ArrowUpRight,
  ArrowDownRight
} from 'lucide-react';

export function ItemCardexLedger({
  startDate: externalStartDate,
  endDate: externalEndDate
}) {
  const { products = [], transactions = [], purchases = [] } = useApp();

  const today = new Date().toISOString().split('T')[0];
  const firstDayOfMonth = new Date(
    new Date().getFullYear(),
    new Date().getMonth(),
    1
  )
    .toISOString()
    .split('T')[0];

  const [selectedItem, setSelectedItem] = useState('ALL');
  const [fromDate, setFromDate] = useState(externalStartDate || firstDayOfMonth);
  const [toDate, setToDate] = useState(externalEndDate || today);
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (externalStartDate) setFromDate(externalStartDate);
  }, [externalStartDate]);

  useEffect(() => {
    if (externalEndDate) setToDate(externalEndDate);
  }, [externalEndDate]);

  const buildLocalCardex = () => {
    const movements = [];

    for (const pur of purchases || []) {
      const d = (pur.date || pur.createdAt || today).toString().split('T')[0];
      if (fromDate && d < fromDate) continue;
      if (toDate && d > toDate) continue;

      const items = Array.isArray(pur.items) ? pur.items : [pur];
      for (const it of items) {
        const name = it.name || it.productName || pur.itemName || 'Purchase Item';
        if (selectedItem !== 'ALL' && name !== selectedItem) continue;
        const qtyIn = Number(it.qty ?? it.quantity ?? pur.qty ?? 0);
        if (!qtyIn) continue;

        movements.push({
          id: `PUR-${pur._id || pur.id || movements.length}-${name}`,
          date: d,
          ref: pur.invoiceNo || pur.poNumber || `PUR-${pur._id || pur.id || ''}`,
          itemName: name,
          movementType: 'PURCHASE IN',
          qtyIn,
          qtyOut: 0
        });
      }
    }

    for (const txn of transactions || []) {
      const d = (txn.date || txn.createdAt || today).toString().split('T')[0];
      if (fromDate && d < fromDate) continue;
      if (toDate && d > toDate) continue;

      const isReturn = ['VOID', 'CANCELLED', 'REFUND', 'RETURN'].includes(
        String(txn.status || txn.type || '').toUpperCase()
      );
      const items = Array.isArray(txn.items) ? txn.items : [];

      for (const it of items) {
        const name = it.name || it.productName || 'Sold Item';
        if (selectedItem !== 'ALL' && name !== selectedItem) continue;
        const qty = Number(it.qty ?? it.quantity ?? 1);

        movements.push({
          id: `TXN-${txn._id || txn.id || movements.length}-${name}`,
          date: d,
          ref: txn.invoiceNo || txn.receiptNo || `SAL-${txn._id || txn.id || ''}`,
          itemName: name,
          movementType: isReturn ? 'RETURN IN' : 'SALE OUT',
          qtyIn: isReturn ? qty : 0,
          qtyOut: isReturn ? 0 : qty
        });
      }
    }

    movements.sort((a, b) => String(a.date).localeCompare(String(b.date)));

    let balance = 0;
    return movements.map((m) => {
      balance = balance + Number(m.qtyIn || 0) - Number(m.qtyOut || 0);
      return { ...m, balance };
    });
  };

  useEffect(() => {
    let active = true;

    const fetchCardex = async () => {
      setLoading(true);
      try {
        const res = await axios.get(`${API_BASE_URL}/reports/item-cardex`, {
          params: { item: selectedItem, fromDate, toDate }
        });

        if (!active) return;

        if (res.data?.success && Array.isArray(res.data?.data?.rows)) {
          setRows(res.data.data.rows);
        } else {
          setRows(buildLocalCardex());
        }
      } catch (err) {
        if (!active) return;
        setRows(buildLocalCardex());
      } finally {
        if (active) setLoading(false);
      }
    };

    fetchCardex();
    return () => {
      active = false;
    };
  }, [selectedItem, fromDate, toDate, transactions, purchases]);

  const itemOptions = useMemo(() => {
    const names = new Set();
    for (const p of products || []) {
      if (p.name) names.add(p.name);
    }
    for (const r of rows) {
      if (r.itemName) names.add(r.itemName);
    }
    return ['ALL', ...Array.from(names)];
  }, [products, rows]);

  const summary = useMemo(() => {
    const totalIn = rows.reduce((s, r) => s + Number(r.qtyIn || 0), 0);
    const totalOut = rows.reduce((s, r) => s + Number(r.qtyOut || 0), 0);
    const closingBal =
      rows.length > 0 ? Number(rows[rows.length - 1].balance ?? totalIn - totalOut) : 0;
    return { totalIn, totalOut, closingBal };
  }, [rows]);

  const columns = [
    {
      key: 'date',
      label: 'Date',
      className: 'text-xs text-slate-500',
      render: (row) => formatDate(row.date)
    },
    {
      key: 'ref',
      label: 'Reference',
      className: 'font-mono text-xs text-slate-500',
      render: (row) => row.ref || '-'
    },
    {
      key: 'itemName',
      label: 'Item',
      render: (row) => (
        <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">
          {row.itemName}
        </span>
      )
    },
    {
      key: 'movementType',
      label: 'Movement',
      render: (row) => (
        <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
          {row.movementType}
        </span>
      )
    },
    {
      key: 'qtyIn',
      label: 'In (+)',
      className: 'text-right text-xs font-semibold text-emerald-600',
      render: (row) => (Number(row.qtyIn || 0) > 0 ? Number(row.qtyIn) : '-')
    },
    {
      key: 'qtyOut',
      label: 'Out (-)',
      className: 'text-right text-xs font-semibold text-rose-600',
      render: (row) => (Number(row.qtyOut || 0) > 0 ? Number(row.qtyOut) : '-')
    },
    {
      key: 'balance',
      label: 'Balance Qty',
      className: 'text-right text-xs font-black text-slate-900 dark:text-slate-100',
      render: (row) => Number(row.balance ?? 0)
    }
  ];

  return (
    <div className="space-y-6">
      <Card className="no-print border-slate-200/80 shadow-sm bg-white dark:bg-slate-900">
        <CardContent className="p-4 grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
          <div className="space-y-1">
            <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
              Item Filter
            </label>
            <select
              value={selectedItem}
              onChange={(e) => setSelectedItem(e.target.value)}
              className="w-full h-10 px-3 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-700 dark:text-slate-200"
            >
              {itemOptions.map((opt) => (
                <option key={opt} value={opt}>
                  {opt === 'ALL' ? 'All Items' : opt}
                </option>
              ))}
            </select>
          </div>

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
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="border-t-2 border-t-emerald-500">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-600">
                Total Stock In
              </p>
              <h4 className="text-base font-black text-emerald-600 mt-0.5">
                {summary.totalIn}
              </h4>
            </div>
            <ArrowUpRight className="w-5 h-5 text-emerald-500" />
          </CardContent>
        </Card>

        <Card className="border-t-2 border-t-rose-500">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-rose-600">
                Total Stock Out
              </p>
              <h4 className="text-base font-black text-rose-600 mt-0.5">
                {summary.totalOut}
              </h4>
            </div>
            <ArrowDownRight className="w-5 h-5 text-rose-500" />
          </CardContent>
        </Card>

        <Card className="border-t-2 border-t-indigo-600">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-indigo-600">
                Net Movement Balance
              </p>
              <h4 className="text-base font-black text-indigo-700 mt-0.5">
                {summary.closingBal}
              </h4>
            </div>
            <History className="w-5 h-5 text-indigo-600" />
          </CardContent>
        </Card>
      </div>

      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 overflow-hidden shadow-sm">
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50/40">
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            Item Cardex Ledger
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            {loading
              ? 'Loading cardex ledger...'
              : `Stock movement from ${formatDate(fromDate)} to ${formatDate(toDate)}`}
          </p>
        </div>

        <Table
          columns={columns}
          data={rows}
          pagination
          totalItems={rows.length}
          itemsPerPage={12}
          currentPage={1}
          onPageChange={() => {}}
          emptyMessage="No item movement entries found for this filter."
        />
      </div>
    </div>
  );
}

export default ItemCardexLedger;