import React, { useState, useEffect, useMemo } from 'react';
import axios from 'axios';
import { API_BASE_URL } from '../../config/api';
import { useApp } from '../../context/AppContext';
import { Card, CardContent } from './Card';
import { Input } from './Input';
import { Table } from './Table';
import { formatPKR, formatDate } from '../../data/store';
import {
  PieChart,
  Calendar,
  TrendingUp,
  Percent,
  ShoppingBag
} from 'lucide-react';

export function SalesAndMargins({
  startDate: externalStartDate,
  endDate: externalEndDate
}) {
  const { transactions = [], products = [] } = useApp();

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
  const [searchTerm, setSearchTerm] = useState('');
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (externalStartDate) setFromDate(externalStartDate);
  }, [externalStartDate]);

  useEffect(() => {
    if (externalEndDate) setToDate(externalEndDate);
  }, [externalEndDate]);

  const buildLocalMargins = () => {
    const productMap = new Map();
    for (const p of products || []) {
      const key = String(p._id || p.id || p.sku || p.name || '').toLowerCase();
      if (key) {
        productMap.set(key, p);
        productMap.set(String(p.name || '').toLowerCase(), p);
      }
    }

    const aggMap = new Map();

    const filteredTxns = (transactions || []).filter((t) => {
      const d = (t.date || t.createdAt || today).toString().split('T')[0];
      const afterFrom = !fromDate || d >= fromDate;
      const beforeTo = !toDate || d <= toDate;
      const isSale =
        !t.status || !['VOID', 'CANCELLED', 'REFUND'].includes(String(t.status).toUpperCase());
      return afterFrom && beforeTo && isSale;
    });

    for (const txn of filteredTxns) {
      const items = Array.isArray(txn.items)
        ? txn.items
        : Array.isArray(txn.lines)
        ? txn.lines
        : [];

      for (const item of items) {
        const name = item.name || item.productName || item.title || 'Item';
        const sku = item.sku || item.code || '';
        const key = String(item.productId || item._id || sku || name).toLowerCase();
        const catalogProd =
          productMap.get(key) || productMap.get(String(name).toLowerCase()) || {};

        const qtySold = Number(item.qty ?? item.quantity ?? 1);
        const unitPrice = Number(
          item.price ?? item.unitPrice ?? item.rate ?? catalogProd.price ?? catalogProd.sellPrice ?? 0
        );
        const unitCost = Number(
          item.cost ?? item.costPrice ?? catalogProd.costPrice ?? catalogProd.cost ?? 0
        );

        const revenue = Number(item.total ?? qtySold * unitPrice);
        const cogs = Number(item.cogs ?? qtySold * unitCost);
        const profit = revenue - cogs;

        const existing = aggMap.get(key) || {
          id: key,
          sku: sku || catalogProd.sku || '-',
          name,
          qtySold: 0,
          revenue: 0,
          cogs: 0,
          profit: 0
        };

        existing.qtySold += qtySold;
        existing.revenue += revenue;
        existing.cogs += cogs;
        existing.profit += profit;
        aggMap.set(key, existing);
      }
    }

    return Array.from(aggMap.values()).map((r) => ({
      ...r,
      marginPct: r.revenue > 0 ? (r.profit / r.revenue) * 100 : 0
    }));
  };

  useEffect(() => {
    let active = true;

    const fetchMargins = async () => {
      setLoading(true);
      try {
        const res = await axios.get(`${API_BASE_URL}/reports/sales-margins`, {
          params: { fromDate, toDate }
        });

        if (!active) return;

        if (res.data?.success && Array.isArray(res.data?.data?.rows)) {
          setRows(res.data.data.rows);
        } else {
          setRows(buildLocalMargins());
        }
      } catch (err) {
        if (!active) return;
        setRows(buildLocalMargins());
      } finally {
        if (active) setLoading(false);
      }
    };

    fetchMargins();
    return () => {
      active = false;
    };
  }, [fromDate, toDate, transactions, products]);

  const filteredRows = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (r) =>
        String(r.name || '').toLowerCase().includes(q) ||
        String(r.sku || '').toLowerCase().includes(q)
    );
  }, [rows, searchTerm]);

  const totals = useMemo(() => {
    const totalQty = filteredRows.reduce((s, r) => s + Number(r.qtySold || 0), 0);
    const totalRevenue = filteredRows.reduce((s, r) => s + Number(r.revenue || 0), 0);
    const totalCogs = filteredRows.reduce((s, r) => s + Number(r.cogs || 0), 0);
    const totalProfit = totalRevenue - totalCogs;
    const avgMargin = totalRevenue > 0 ? (totalProfit / totalRevenue) * 100 : 0;
    return { totalQty, totalRevenue, totalCogs, totalProfit, avgMargin };
  }, [filteredRows]);

  const columns = [
    {
      key: 'sku',
      label: 'SKU / Code',
      className: 'font-mono text-xs text-slate-500',
      render: (row) => row.sku || '-'
    },
    {
      key: 'name',
      label: 'Product / Item',
      render: (row) => (
        <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">
          {row.name}
        </span>
      )
    },
    {
      key: 'qtySold',
      label: 'Qty Sold',
      className: 'text-right text-xs font-medium text-slate-700 dark:text-slate-300',
      render: (row) => Number(row.qtySold || 0)
    },
    {
      key: 'revenue',
      label: 'Sales Revenue',
      className: 'text-right text-xs font-semibold text-emerald-600',
      render: (row) => formatPKR(row.revenue || 0)
    },
    {
      key: 'cogs',
      label: 'COGS',
      className: 'text-right text-xs font-medium text-amber-700 dark:text-amber-400',
      render: (row) => formatPKR(row.cogs || 0)
    },
    {
      key: 'profit',
      label: 'Gross Profit',
      className: 'text-right text-xs font-black text-indigo-600 dark:text-indigo-400',
      render: (row) => formatPKR(row.profit ?? Number(row.revenue || 0) - Number(row.cogs || 0))
    },
    {
      key: 'marginPct',
      label: 'Margin %',
      className: 'text-right text-xs font-bold',
      render: (row) => {
        const pct =
          row.marginPct !== undefined
            ? Number(row.marginPct)
            : Number(row.revenue || 0) > 0
            ? ((Number(row.revenue || 0) - Number(row.cogs || 0)) / Number(row.revenue || 0)) * 100
            : 0;
        return (
          <span className={pct >= 0 ? 'text-emerald-600' : 'text-rose-600'}>
            {pct.toFixed(1)}%
          </span>
        );
      }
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
              Search Item / SKU
            </label>
            <Input
              type="text"
              placeholder="Filter by product or SKU..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="h-10 text-xs border-slate-200"
            />
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="border-t-2 border-t-emerald-500">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-600">
                Total Sales
              </p>
              <h4 className="text-base font-black text-emerald-600 mt-0.5">
                {formatPKR(totals.totalRevenue)}
              </h4>
            </div>
            <ShoppingBag className="w-5 h-5 text-emerald-500" />
          </CardContent>
        </Card>

        <Card className="border-t-2 border-t-amber-500">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-amber-600">
                Total COGS
              </p>
              <h4 className="text-base font-black text-amber-700 mt-0.5">
                {formatPKR(totals.totalCogs)}
              </h4>
            </div>
            <PieChart className="w-5 h-5 text-amber-500" />
          </CardContent>
        </Card>

        <Card className="border-t-2 border-t-indigo-600">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-indigo-600">
                Gross Profit
              </p>
              <h4 className="text-base font-black text-indigo-700 mt-0.5">
                {formatPKR(totals.totalProfit)}
              </h4>
            </div>
            <TrendingUp className="w-5 h-5 text-indigo-600" />
          </CardContent>
        </Card>

        <Card className="border-t-2 border-t-violet-500">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-violet-600">
                Avg Profit Margin
              </p>
              <h4 className="text-base font-black text-violet-700 mt-0.5">
                {totals.avgMargin.toFixed(1)}%
              </h4>
            </div>
            <Percent className="w-5 h-5 text-violet-500" />
          </CardContent>
        </Card>
      </div>

      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 overflow-hidden shadow-sm">
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50/40">
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            Sales &amp; Margins Report
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            {loading
              ? 'Calculating margins...'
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
          emptyMessage="No sales margin records found for the selected period."
        />
      </div>
    </div>
  );
}

export default SalesAndMargins;