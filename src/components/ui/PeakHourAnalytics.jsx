import React, { useState, useEffect, useMemo } from 'react';
import axios from 'axios';
import { API_BASE_URL } from '../../config/api';
import { useApp } from '../../context/AppContext';
import { Card, CardContent } from './Card';
import { Input } from './Input';
import { Table } from './Table';
import { formatPKR, formatDate } from '../../data/store';
import {
  Clock,
  Calendar,
  TrendingUp,
  ShoppingBag
} from 'lucide-react';

const formatHourLabel = (hour) => {
  const h = Number(hour);
  const startPeriod = h >= 12 ? 'PM' : 'AM';
  const start12 = h % 12 === 0 ? 12 : h % 12;
  const nextH = (h + 1) % 24;
  const endPeriod = nextH >= 12 ? 'PM' : 'AM';
  const end12 = nextH % 12 === 0 ? 12 : nextH % 12;
  return `${start12}:00 ${startPeriod} - ${end12}:00 ${endPeriod}`;
};

export function PeakHourAnalytics({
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
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (externalStartDate) setFromDate(externalStartDate);
  }, [externalStartDate]);

  useEffect(() => {
    if (externalEndDate) setToDate(externalEndDate);
  }, [externalEndDate]);

  const buildLocalHourly = () => {
    const hourBuckets = Array.from({ length: 24 }, (_, h) => ({
      id: h,
      hour: h,
      slotLabel: formatHourLabel(h),
      ordersCount: 0,
      salesAmount: 0
    }));

    for (const txn of transactions || []) {
      const rawDate = txn.date || txn.createdAt || today;
      const d = String(rawDate).split('T')[0];
      if (fromDate && d < fromDate) continue;
      if (toDate && d > toDate) continue;

      const parsedDate = new Date(rawDate);
      const hour = !Number.isNaN(parsedDate.getTime())
        ? parsedDate.getHours()
        : 12;

      const amt = Number(txn.total ?? txn.amount ?? 0);
      hourBuckets[hour].ordersCount += 1;
      hourBuckets[hour].salesAmount += amt;
    }

    const totalSalesAll = hourBuckets.reduce((s, b) => s + b.salesAmount, 0);

    return hourBuckets
      .filter((b) => b.ordersCount > 0 || b.salesAmount > 0)
      .map((b) => ({
        ...b,
        sharePct: totalSalesAll > 0 ? (b.salesAmount / totalSalesAll) * 100 : 0
      }))
      .sort((a, b) => b.salesAmount - a.salesAmount);
  };

  useEffect(() => {
    let active = true;

    const loadHourly = async () => {
      setLoading(true);
      try {
        const res = await axios.get(`${API_BASE_URL}/reports/peak-hours`, {
          params: { fromDate, toDate }
        });

        if (!active) return;

        if (res.data?.success && Array.isArray(res.data?.data?.rows)) {
          setRows(res.data.data.rows);
        } else {
          setRows(buildLocalHourly());
        }
      } catch (err) {
        if (!active) return;
        setRows(buildLocalHourly());
      } finally {
        if (active) setLoading(false);
      }
    };

    loadHourly();
    return () => {
      active = false;
    };
  }, [fromDate, toDate, transactions]);

  const summary = useMemo(() => {
    const peakSlot = rows.length > 0 ? rows[0] : null;
    const totalOrders = rows.reduce((s, r) => s + Number(r.ordersCount || 0), 0);
    const totalSales = rows.reduce((s, r) => s + Number(r.salesAmount || 0), 0);
    return { peakSlot, totalOrders, totalSales };
  }, [rows]);

  const columns = [
    {
      key: 'slotLabel',
      label: 'Time Slot',
      render: (row) => (
        <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">
          {row.slotLabel || formatHourLabel(row.hour ?? 0)}
        </span>
      )
    },
    {
      key: 'ordersCount',
      label: 'Orders / Bills',
      className: 'text-right text-xs font-medium text-slate-700 dark:text-slate-300',
      render: (row) => Number(row.ordersCount || 0)
    },
    {
      key: 'salesAmount',
      label: 'Sales Volume',
      className: 'text-right text-xs font-black text-emerald-600',
      render: (row) => formatPKR(row.salesAmount || 0)
    },
    {
      key: 'sharePct',
      label: 'Share %',
      className: 'text-right text-xs font-bold text-indigo-600 dark:text-indigo-400',
      render: (row) => `${Number(row.sharePct || 0).toFixed(1)}%`
    }
  ];

  return (
    <div className="space-y-6">
      <Card className="no-print border-slate-200/80 shadow-sm bg-white dark:bg-slate-900">
        <CardContent className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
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
        <Card className="border-t-2 border-t-indigo-600">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-indigo-600">
                Peak Hour Slot
              </p>
              <h4 className="text-sm font-black text-indigo-700 mt-0.5">
                {summary.peakSlot ? summary.peakSlot.slotLabel : 'No Data'}
              </h4>
            </div>
            <Clock className="w-5 h-5 text-indigo-600" />
          </CardContent>
        </Card>

        <Card className="border-t-2 border-t-amber-500">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-amber-600">
                Total Orders
              </p>
              <h4 className="text-base font-black text-amber-700 mt-0.5">
                {summary.totalOrders}
              </h4>
            </div>
            <ShoppingBag className="w-5 h-5 text-amber-500" />
          </CardContent>
        </Card>

        <Card className="border-t-2 border-t-emerald-500">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-600">
                Total Period Sales
              </p>
              <h4 className="text-base font-black text-emerald-600 mt-0.5">
                {formatPKR(summary.totalSales)}
              </h4>
            </div>
            <TrendingUp className="w-5 h-5 text-emerald-500" />
          </CardContent>
        </Card>
      </div>

      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 overflow-hidden shadow-sm">
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50/40">
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            Peak-Hour Analytics
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            {loading
              ? 'Analyzing hourly sales...'
              : `Hourly breakdown from ${formatDate(fromDate)} to ${formatDate(toDate)}`}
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
          emptyMessage="No hourly sales data recorded for this period."
        />
      </div>
    </div>
  );
}

export default PeakHourAnalytics;