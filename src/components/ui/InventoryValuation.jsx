import React, { useState, useEffect, useMemo } from 'react';
import axios from 'axios';
import { API_BASE_URL } from '../../config/api';
import { useApp } from '../../context/AppContext';
import { Card, CardContent } from './Card';
import { Input } from './Input';
import { Table } from './Table';
import { formatPKR } from '../../data/store';
import {
  PackageCheck,
  Boxes,
  DollarSign,
  TrendingUp
} from 'lucide-react';

export function InventoryValuation() {
  const { products = [] } = useApp();

  const [searchTerm, setSearchTerm] = useState('');
  const [hideZeroStock, setHideZeroStock] = useState(true);
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);

  const buildLocalValuation = () => {
    return (products || []).map((p, idx) => {
      const qty = Number(p.stock ?? p.quantity ?? p.qty ?? 0);
      const unitCost = Number(p.costPrice ?? p.cost ?? 0);
      const sellPrice = Number(p.price ?? p.sellPrice ?? unitCost);
      const stockValue = qty * unitCost;
      const retailValue = qty * sellPrice;

      return {
        id: p._id || p.id || idx + 1,
        sku: p.sku || p.code || `ITM-${idx + 1}`,
        name: p.name || p.title || 'Unnamed Item',
        category: p.category || p.categoryName || 'General',
        qty,
        unitCost,
        sellPrice,
        stockValue,
        retailValue
      };
    });
  };

  useEffect(() => {
    let active = true;

    const loadValuation = async () => {
      setLoading(true);
      try {
        const res = await axios.get(`${API_BASE_URL}/reports/inventory-valuation`, {
          params: { hideZero: hideZeroStock }
        });

        if (!active) return;

        if (res.data?.success && Array.isArray(res.data?.data?.rows)) {
          setRows(res.data.data.rows);
        } else {
          setRows(buildLocalValuation());
        }
      } catch (err) {
        if (!active) return;
        setRows(buildLocalValuation());
      } finally {
        if (active) setLoading(false);
      }
    };

    loadValuation();
    return () => {
      active = false;
    };
  }, [products, hideZeroStock]);

  const filteredRows = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return rows.filter((r) => {
      if (hideZeroStock && Number(r.qty || 0) === 0) return false;
      if (!q) return true;
      return (
        String(r.name || '').toLowerCase().includes(q) ||
        String(r.sku || '').toLowerCase().includes(q) ||
        String(r.category || '').toLowerCase().includes(q)
      );
    });
  }, [rows, searchTerm, hideZeroStock]);

  const totals = useMemo(() => {
    const skuCount = filteredRows.length;
    const totalUnits = filteredRows.reduce((s, r) => s + Number(r.qty || 0), 0);
    const totalCostValue = filteredRows.reduce(
      (s, r) => s + Number(r.stockValue ?? Number(r.qty || 0) * Number(r.unitCost || 0)),
      0
    );
    const totalRetailValue = filteredRows.reduce(
      (s, r) => s + Number(r.retailValue ?? Number(r.qty || 0) * Number(r.sellPrice || 0)),
      0
    );
    return { skuCount, totalUnits, totalCostValue, totalRetailValue };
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
      label: 'Item Name',
      render: (row) => (
        <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">
          {row.name}
        </span>
      )
    },
    {
      key: 'category',
      label: 'Category',
      className: 'text-xs text-slate-500',
      render: (row) => row.category || 'General'
    },
    {
      key: 'qty',
      label: 'On-Hand Qty',
      className: 'text-right text-xs font-bold text-slate-800 dark:text-slate-200',
      render: (row) => Number(row.qty || 0)
    },
    {
      key: 'unitCost',
      label: 'Unit Cost',
      className: 'text-right text-xs text-slate-600 dark:text-slate-400',
      render: (row) => formatPKR(row.unitCost || 0)
    },
    {
      key: 'stockValue',
      label: 'Valuation (Cost)',
      className: 'text-right text-xs font-black text-indigo-600 dark:text-indigo-400',
      render: (row) =>
        formatPKR(row.stockValue ?? Number(row.qty || 0) * Number(row.unitCost || 0))
    },
    {
      key: 'retailValue',
      label: 'Potential Retail',
      className: 'text-right text-xs font-semibold text-emerald-600',
      render: (row) =>
        formatPKR(row.retailValue ?? Number(row.qty || 0) * Number(row.sellPrice || 0))
    }
  ];

  return (
    <div className="space-y-6">
      <Card className="no-print border-slate-200/80 shadow-sm bg-white dark:bg-slate-900">
        <CardContent className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
          <div className="space-y-1">
            <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
              Search Item / SKU / Category
            </label>
            <Input
              type="text"
              placeholder="Search inventory items..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="h-10 text-xs border-slate-200"
            />
          </div>

          <div className="h-10 flex items-center justify-between px-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Hide Zero Stock Items
            </span>
            <input
              type="checkbox"
              checked={hideZeroStock}
              onChange={(e) => setHideZeroStock(e.target.checked)}
              className="w-4 h-4 accent-indigo-600 cursor-pointer"
            />
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="border-t-2 border-t-slate-500">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Active SKUs
              </p>
              <h4 className="text-base font-black text-slate-800 dark:text-slate-100 mt-0.5">
                {totals.skuCount}
              </h4>
            </div>
            <PackageCheck className="w-5 h-5 text-slate-400" />
          </CardContent>
        </Card>

        <Card className="border-t-2 border-t-amber-500">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-amber-600">
                Total Units
              </p>
              <h4 className="text-base font-black text-amber-700 mt-0.5">
                {totals.totalUnits}
              </h4>
            </div>
            <Boxes className="w-5 h-5 text-amber-500" />
          </CardContent>
        </Card>

        <Card className="border-t-2 border-t-indigo-600">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-indigo-600">
                Stock Cost Value
              </p>
              <h4 className="text-base font-black text-indigo-700 mt-0.5">
                {formatPKR(totals.totalCostValue)}
              </h4>
            </div>
            <DollarSign className="w-5 h-5 text-indigo-600" />
          </CardContent>
        </Card>

        <Card className="border-t-2 border-t-emerald-500">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-600">
                Retail Value
              </p>
              <h4 className="text-base font-black text-emerald-600 mt-0.5">
                {formatPKR(totals.totalRetailValue)}
              </h4>
            </div>
            <TrendingUp className="w-5 h-5 text-emerald-500" />
          </CardContent>
        </Card>
      </div>

      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 overflow-hidden shadow-sm">
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50/40">
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            Inventory Valuation Report
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            {loading ? 'Loading inventory valuation...' : 'Current stock valuation by cost'}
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
          emptyMessage="No inventory items found for valuation."
        />
      </div>
    </div>
  );
}

export default InventoryValuation;