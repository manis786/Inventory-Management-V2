import React, { useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { Card, CardContent } from './Card';
import { Button } from './Button';
import { Input } from './Input';
import { formatPKR, formatDate } from '../../data/store';
import {
  PackageSearch,
  RefreshCw,
  Download,
  Printer,
  Clock,
  AlertTriangle,
  Boxes,
  Wallet
} from 'lucide-react';

const BUCKETS = [
  { id: 'ALL', label: 'All Buckets' },
  { id: '0-30', label: '0–30 Days' },
  { id: '31-60', label: '31–60 Days' },
  { id: '61-90', label: '61–90 Days' },
  { id: '90+', label: '90+ Days' }
];

const getBucket = (days) => {
  if (days <= 30) return '0-30';
  if (days <= 60) return '31-60';
  if (days <= 90) return '61-90';
  return '90+';
};

const getBucketStyle = (bucket) => {
  switch (bucket) {
    case '0-30':
      return 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300';
    case '31-60':
      return 'bg-sky-100 text-sky-700 dark:bg-sky-950/40 dark:text-sky-300';
    case '61-90':
      return 'bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300';
    default:
      return 'bg-rose-100 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300';
  }
};

export function StockAging() {
  const { products = [], purchases = [], categories = [], refreshAllData, dataVersion } = useApp();

  const [searchQuery, setSearchQuery] = useState('');
  const [bucketFilter, setBucketFilter] = useState('ALL');
  const [isRefreshing, setIsRefreshing] = useState(false);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    try {
      await refreshAllData();
    } finally {
      setIsRefreshing(false);
    }
  };

  // Map each product ID to its most recent purchase date
  const latestPurchaseByProduct = useMemo(() => {
    const map = {};
    (purchases || []).forEach((po) => {
      const poDateRaw = po.date || po.createdAt || po.updatedAt;
      if (!poDateRaw) return;
      const poTime = new Date(poDateRaw).getTime();
      if (Number.isNaN(poTime)) return;

      (po.items || []).forEach((item) => {
        const prodId = typeof item.product === 'object' ? item.product?._id : item.product;
        if (!prodId) return;
        const key = String(prodId);
        if (!map[key] || poTime > map[key]) {
          map[key] = poTime;
        }
      });
    });
    return map;
  }, [purchases, dataVersion]);

  const rows = useMemo(() => {
    const now = Date.now();
    const dayMs = 1000 * 60 * 60 * 24;

    return (products || [])
      .map((p) => {
        const qty = Number(p.stock ?? p.quantity ?? 0);
        const unitCost = Number(p.costPrice ?? p.purchasePrice ?? 0);
        const stockValue = qty * unitCost;

        const productIdStr = String(p._id || p.id || '');
        const lastPurchaseTime = latestPurchaseByProduct[productIdStr];
        const fallbackTime = new Date(p.lastRestocked || p.updatedAt || p.createdAt || now).getTime();
        const refTime = lastPurchaseTime || (Number.isNaN(fallbackTime) ? now : fallbackTime);
        const ageDays = Math.max(0, Math.floor((now - refTime) / dayMs));
        const bucket = getBucket(ageDays);

        const catId = typeof p.category === 'object' ? p.category?._id : p.category;
        const catObj = (categories || []).find((c) => String(c._id) === String(catId));

        return {
          _id: p._id || p.id,
          sku: p.id || p.sku || p.barcode || '-',
          name: p.name || 'Unnamed Product',
          categoryName: catObj?.name || 'Uncategorized',
          qty,
          unitCost,
          stockValue,
          refDate: new Date(refTime).toISOString(),
          ageDays,
          bucket
        };
      })
      .filter((r) => r.qty > 0)
      .sort((a, b) => b.ageDays - a.ageDays);
  }, [products, categories, latestPurchaseByProduct, dataVersion]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return rows.filter((r) => {
      const matchesBucket = bucketFilter === 'ALL' || r.bucket === bucketFilter;
      const matchesQuery =
        !q ||
        r.name.toLowerCase().includes(q) ||
        r.sku.toLowerCase().includes(q) ||
        r.categoryName.toLowerCase().includes(q);
      return matchesBucket && matchesQuery;
    });
  }, [rows, searchQuery, bucketFilter]);

  const summary = useMemo(() => {
    const totalUnits = rows.reduce((s, r) => s + r.qty, 0);
    const totalValue = rows.reduce((s, r) => s + r.stockValue, 0);
    const aging60PlusValue = rows
      .filter((r) => r.ageDays > 60)
      .reduce((s, r) => s + r.stockValue, 0);
    return {
      itemCount: rows.length,
      totalUnits,
      totalValue,
      aging60PlusValue
    };
  }, [rows]);

  const handleExportCSV = () => {
    const headers = ['SKU', 'Product', 'Category', 'Qty', 'Unit Cost', 'Stock Value', 'Last Receipt Date', 'Age (Days)', 'Bucket'];
    const csvRows = [
      headers.join(','),
      ...filteredRows.map((r) =>
        [
          `"${String(r.sku).replace(/"/g, '""')}"`,
          `"${String(r.name).replace(/"/g, '""')}"`,
          `"${String(r.categoryName).replace(/"/g, '""')}"`,
          r.qty,
          r.unitCost,
          r.stockValue,
          formatDate(r.refDate),
          r.ageDays,
          r.bucket
        ].join(',')
      )
    ];

    const blob = new Blob([csvRows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `stock-aging-${new Date().toISOString().split('T')[0]}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 pb-4 border-b border-slate-200/60 dark:border-slate-800 no-print">
        <div>
          <h1 className="text-xl md:text-2xl font-black text-slate-900 dark:text-white tracking-tight flex items-center gap-2">
            <PackageSearch className="w-6 h-6 text-indigo-600" /> Stock Aging Report
          </h1>
          <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5">
            Track inventory age by latest purchase receipt date and identify slow-moving stock.
          </p>
        </div>
        <div className="flex items-center gap-2 w-full md:w-auto">
          <Button variant="outline" size="sm" icon={RefreshCw} onClick={handleRefresh} disabled={isRefreshing}>
            {isRefreshing ? 'Refreshing...' : 'Refresh'}
          </Button>
          <Button variant="outline" size="sm" icon={Download} onClick={handleExportCSV}>
            Export CSV
          </Button>
          <Button variant="primary" size="sm" icon={Printer} onClick={() => window.print()}>
            Print
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="border-t-2 border-t-indigo-600">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Active SKUs</p>
              <h4 className="text-lg font-black text-slate-900 dark:text-white mt-0.5 tabular-nums">{summary.itemCount}</h4>
            </div>
            <Boxes className="w-5 h-5 text-indigo-500" />
          </CardContent>
        </Card>

        <Card className="border-t-2 border-t-sky-500">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Total Units in Stock</p>
              <h4 className="text-lg font-black text-slate-900 dark:text-white mt-0.5 tabular-nums">{summary.totalUnits.toLocaleString()}</h4>
            </div>
            <Clock className="w-5 h-5 text-sky-500" />
          </CardContent>
        </Card>

        <Card className="border-t-2 border-t-emerald-500">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Total Stock Value</p>
              <h4 className="text-lg font-black text-emerald-600 dark:text-emerald-400 mt-0.5 tabular-nums">{formatPKR(summary.totalValue)}</h4>
            </div>
            <Wallet className="w-5 h-5 text-emerald-500" />
          </CardContent>
        </Card>

        <Card className="border-t-2 border-t-rose-500">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">60+ Days Aging Value</p>
              <h4 className="text-lg font-black text-rose-600 dark:text-rose-400 mt-0.5 tabular-nums">{formatPKR(summary.aging60PlusValue)}</h4>
            </div>
            <AlertTriangle className="w-5 h-5 text-rose-500" />
          </CardContent>
        </Card>
      </div>

      <Card className="no-print border-slate-200/80 shadow-sm bg-white dark:bg-slate-900">
        <CardContent className="p-4 flex flex-col md:flex-row gap-4 justify-between items-stretch md:items-center">
          <div className="w-full md:w-80">
            <Input
              placeholder="Search by SKU, product, or category..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {BUCKETS.map((b) => (
              <button
                key={b.id}
                onClick={() => setBucketFilter(b.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer border ${
                  bucketFilter === b.id
                    ? 'bg-indigo-600 text-white border-indigo-600'
                    : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-indigo-400'
                }`}
              >
                {b.label}
              </button>
            ))}
          </div>
        </CardContent>
      </Card>

      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 uppercase text-[10px] font-bold text-slate-500 dark:text-slate-400">
              <tr>
                <th className="p-3">SKU</th>
                <th className="p-3">Product</th>
                <th className="p-3">Category</th>
                <th className="p-3 text-right">Qty</th>
                <th className="p-3 text-right">Unit Cost</th>
                <th className="p-3 text-right">Stock Value</th>
                <th className="p-3">Last Receipt</th>
                <th className="p-3 text-right">Age (Days)</th>
                <th className="p-3 text-center">Bucket</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredRows.map((row) => (
                <tr key={row._id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                  <td className="p-3 font-mono text-slate-500 dark:text-slate-400">{row.sku}</td>
                  <td className="p-3 font-bold text-slate-800 dark:text-slate-100">{row.name}</td>
                  <td className="p-3 text-slate-600 dark:text-slate-300">{row.categoryName}</td>
                  <td className="p-3 text-right font-semibold tabular-nums">{row.qty.toLocaleString()}</td>
                  <td className="p-3 text-right tabular-nums">{formatPKR(row.unitCost)}</td>
                  <td className="p-3 text-right font-bold text-slate-900 dark:text-white tabular-nums">{formatPKR(row.stockValue)}</td>
                  <td className="p-3 text-slate-500 dark:text-slate-400">{formatDate(row.refDate)}</td>
                  <td className="p-3 text-right font-bold tabular-nums">{row.ageDays}</td>
                  <td className="p-3 text-center">
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${getBucketStyle(row.bucket)}`}>
                      {row.bucket} Days
                    </span>
                  </td>
                </tr>
              ))}
              {filteredRows.length === 0 && (
                <tr>
                  <td colSpan="9" className="p-8 text-center text-slate-400 dark:text-slate-500">
                    No in-stock items match the selected filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export default StockAging;
