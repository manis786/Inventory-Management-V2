import React, { useMemo, useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import { API_BASE_URL } from '../../config/api';
import { useApp } from '../../context/AppContext';
import { Card, CardContent } from './Card';
import { Button } from './Button';
import { Input } from './Input';
import { Select } from './Select';
import { Modal } from './Modal';
import { formatPKR, formatDate } from '../../data/store';
import { downloadStatementPdf } from '../../utils/exportStatementPdf';
import {
  Contact2,
  RefreshCw,
  Download,
  FileDown,
  Printer,
  Calendar,
  PlusCircle
} from 'lucide-react';

export function VendorLedger() {
  const {
    suppliers = [],
    products = [],
    purchases = [],
    transactions = [],
    storeSettings,
    addSupplierPayment,
    refreshAllData,
    addToast,
    dataVersion
  } = useApp();

  const todayStr = new Date().toISOString().split('T')[0];
  const firstDayOfMonthStr = new Date(new Date().getFullYear(), new Date().getMonth(), 1)
    .toISOString()
    .split('T')[0];

  const [selectedSupplierId, setSelectedSupplierId] = useState('');
  const [startDate, setStartDate] = useState(firstDayOfMonthStr);
  const [endDate, setEndDate] = useState(todayStr);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [dbTransactions, setDbTransactions] = useState([]);

  // Record Supplier Payment Modal state matching payments.controller.js payload
  const [payModalOpen, setPayModalOpen] = useState(false);
  const [amountPaid, setAmountPaid] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('Cash');
  const [referenceNo, setReferenceNo] = useState('');
  const [isPaying, setIsPaying] = useState(false);

  const fetchDbTransactions = useCallback(async () => {
    try {
      const token = localStorage.getItem('token');
      const headers = token ? { Authorization: `Bearer ${token}` } : {};
      const res = await axios.get(`${API_BASE_URL}/transactions`, { headers });
      const list = Array.isArray(res.data) ? res.data : res.data?.data || [];
      setDbTransactions(list);
    } catch {
      setDbTransactions([]);
    }
  }, []);

  useEffect(() => {
    fetchDbTransactions();
  }, [fetchDbTransactions, dataVersion]);

  useEffect(() => {
    if (!selectedSupplierId && Array.isArray(suppliers) && suppliers.length > 0) {
      setSelectedSupplierId(suppliers[0]._id || suppliers[0].id || '');
    }
  }, [suppliers, selectedSupplierId]);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    try {
      await Promise.allSettled([refreshAllData(), fetchDbTransactions()]);
    } finally {
      setIsRefreshing(false);
    }
  };

  const selectedSupplier = useMemo(() => {
    return (
      (suppliers || []).find(
        (s) => String(s._id || s.id) === String(selectedSupplierId)
      ) || null
    );
  }, [suppliers, selectedSupplierId]);

  const resolveProductName = (item) => {
    if (typeof item.product === 'object' && item.product?.name) {
      return item.product.name;
    }
    if (item.name || item.productName) {
      return item.name || item.productName;
    }
    const prodId = String(
      typeof item.product === 'object'
        ? item.product?._id || item.product?.id
        : item.productId || item.product || ''
    );
    const found = (products || []).find(
      (p) => String(p._id || p.id) === prodId
    );
    return found?.name || (prodId ? `Item (${prodId.slice(-5)})` : 'Item');
  };

  // Normalize payment mode strictly to "Cash" or "Bank"
  const getCashOrBankMode = (txn) => {
    const bucket = String(txn?.paymentBucket || '').trim().toUpperCase();
    const method = String(txn?.paymentMethod || txn?.method || '').trim().toLowerCase();
    if (bucket === 'CASH' || method === 'cash') {
      return 'Cash';
    }
    return 'Bank';
  };

  const handleRecordVendorPayment = async (e) => {
    e.preventDefault();
    if (!selectedSupplier) return;

    const paidVal = Number(amountPaid);
    if (!paidVal || paidVal <= 0) {
      addToast?.('Please enter a valid positive amount', 'error');
      return;
    }

    const supId = selectedSupplier._id || selectedSupplier.id;
    const token = localStorage.getItem('token');
    const headers = token ? { Authorization: `Bearer ${token}` } : {};

    setIsPaying(true);
    try {
      await axios.post(
        `${API_BASE_URL}/payments/pay-supplier`,
        {
          supplierId: supId,
          amountPaid: paidVal,
          paymentMethod,
          referenceNo: referenceNo.trim() || undefined
        },
        { headers }
      );
      await Promise.allSettled([refreshAllData(), fetchDbTransactions()]);
      addToast?.(`Supplier payment of ${formatPKR(paidVal)} recorded via ${paymentMethod}!`, 'success');
      setAmountPaid('');
      setReferenceNo('');
      setPaymentMethod('Cash');
      setPayModalOpen(false);
    } catch (err) {
      if (typeof addSupplierPayment === 'function') {
        await addSupplierPayment(supId, paidVal, paymentMethod);
      }
      addToast?.(
        err.response?.data?.message || 'Failed to record supplier payment',
        'error'
      );
    } finally {
      setIsPaying(false);
    }
  };

  const statementData = useMemo(() => {
    const emptyAging = { d0_30: 0, d31_60: 0, d61_90: 0, d90_plus: 0 };

    if (!selectedSupplier) {
      return {
        openingBalance: 0,
        rows: [],
        totalCredits: 0,
        totalDebits: 0,
        closingBalance: 0,
        aging: emptyAging
      };
    }

    const supId = String(selectedSupplier._id || selectedSupplier.id);
    const allEntries = [];
    const aging = { d0_30: 0, d31_60: 0, d61_90: 0, d90_plus: 0 };
    const nowTime = Date.now();
    const dayMs = 1000 * 60 * 60 * 24;

    const sourceTransactions = dbTransactions.length > 0 ? dbTransactions : transactions;

    // Collect actual PAY_SUPPLIER transactions for this supplier
    const paymentTxns = (sourceTransactions || []).filter((t) => {
      const isSupplierPay =
        String(t?.type || '').toUpperCase() === 'PAY_SUPPLIER' ||
        String(t?.type || '').toLowerCase() === 'supplier_payment';
      if (!isSupplierPay) return false;

      const tSupId = String(
        typeof t.supplier === 'object'
          ? t.supplier?._id || t.supplier?.id
          : t.supplierId || t.supplier || ''
      );
      return tSupId === supId;
    });

    const totalRecordedPayments = paymentTxns.reduce(
      (sum, t) => sum + Number(t.totalAmount ?? t.amount ?? 0),
      0
    );

    // 1. Approved/Received Purchase Orders / Bills (Credit increases supplier payable)
    const supplierBills = (purchases || []).filter((po) => {
      const poSupId = String(
        typeof po.supplier === 'object'
          ? po.supplier?._id || po.supplier?.id
          : po.supplier || po.supplierId || ''
      );
      if (poSupId !== supId) return false;
      const status = String(po.status || '');
      return ['Approved', 'Received'].includes(status);
    });

    let totalBilledAmount = 0;

    supplierBills.forEach((po) => {
      const billTotal = Number(po.totalAmount ?? po.grandTotal ?? po.total ?? 0);
      if (billTotal <= 0) return;

      totalBilledAmount += billTotal;

      const rawDate = po.date || po.createdAt || todayStr;
      const dateObj = new Date(rawDate);
      const isoDate = Number.isNaN(dateObj.getTime())
        ? todayStr
        : dateObj.toISOString().split('T')[0];
      const sortTime = Number.isNaN(dateObj.getTime()) ? nowTime : dateObj.getTime();

      const refNo =
        po.poNumber ||
        `PO-${String(po._id || '').slice(-5).toUpperCase()}`;

      const rawItems = Array.isArray(po.items) ? po.items : [];
      const itemLines = rawItems.map((it) => {
        const qty = Number(it.quantity ?? it.qty ?? 1);
        const cost = Number(it.costPrice ?? it.price ?? it.unitCost ?? 0);
        const lineTotal = Number(it.total ?? qty * cost);
        return `${resolveProductName(it)} — Qty: ${qty} × ${formatPKR(cost)} = ${formatPKR(lineTotal)}`;
      });

      const detailLines = [
        'Purchase Bill',
        ...itemLines
      ];

      allEntries.push({
        id: `PO-${po._id || refNo}`,
        date: isoDate,
        sortTime,
        code: 'BILL',
        ref: refNo,
        detailLines,
        debits: 0,
        credits: billTotal
      });

      // Aging buckets on unpaid bill amount
      const paidAmt = Number(po.paidAmount || 0);
      const dueAmt =
        po.paymentStatus === 'Paid'
          ? 0
          : po.remainingAmount !== undefined
          ? Number(po.remainingAmount)
          : Math.max(0, billTotal - paidAmt);

      if (dueAmt > 0) {
        const ageDays = Math.max(0, Math.floor((nowTime - sortTime) / dayMs));
        if (ageDays <= 30) aging.d0_30 += dueAmt;
        else if (ageDays <= 60) aging.d31_60 += dueAmt;
        else if (ageDays <= 90) aging.d61_90 += dueAmt;
        else aging.d90_plus += dueAmt;
      }
    });

    // 2. Supplier Payment vouchers from PAY_SUPPLIER transactions (Debit decreases supplier payable)
    paymentTxns.forEach((t, idx) => {
      const paidAmt = Number(t.totalAmount ?? t.amount ?? 0);
      if (paidAmt <= 0) return;

      const rawDate = t.date || t.createdAt || todayStr;
      const dateObj = new Date(rawDate);
      const isoDate = Number.isNaN(dateObj.getTime())
        ? todayStr
        : dateObj.toISOString().split('T')[0];
      const sortTime = Number.isNaN(dateObj.getTime()) ? nowTime : dateObj.getTime();

      const mode = getCashOrBankMode(t);
      const voucherRef =
        t.refId ||
        t.referenceNo ||
        `VCH-${String(t._id || idx + 1).slice(-5).toUpperCase()}`;
      const rawMethodText = t.paymentMethod ? ` (${t.paymentMethod})` : '';
      const descText =
        t.notes ||
        `Supplier payment paid via ${mode}${rawMethodText}`;

      allEntries.push({
        id: `VPAY-${t._id || idx}`,
        date: isoDate,
        sortTime,
        code: 'PAY',
        ref: voucherRef,
        detailLines: [
          `Payment Paid — ${mode}`,
          `Description: ${descText}`
        ],
        debits: paidAmt,
        credits: 0
      });
    });

    const currentSupplierBalance = Number(selectedSupplier.balance ?? 0);
    const derivedOpening =
      currentSupplierBalance - (totalBilledAmount - totalRecordedPayments);

    allEntries.sort((a, b) => a.sortTime - b.sortTime);

    let running = derivedOpening;
    const periodRows = [];
    let periodDebits = 0;
    let periodCredits = 0;

    allEntries.forEach((entry) => {
      const beforeStart = startDate && entry.date < startDate;
      const afterEnd = endDate && entry.date > endDate;

      if (beforeStart) {
        running += entry.credits - entry.debits;
        return;
      }

      if (afterEnd) {
        return;
      }

      running += entry.credits - entry.debits;
      periodDebits += entry.debits;
      periodCredits += entry.credits;

      periodRows.push({
        ...entry,
        balance: running
      });
    });

    const openingForPeriod =
      periodRows.length > 0
        ? periodRows[0].balance - (periodRows[0].credits - periodRows[0].debits)
        : derivedOpening +
          allEntries
            .filter((e) => startDate && e.date < startDate)
            .reduce((sum, e) => sum + (e.credits - e.debits), 0);

    const closingForPeriod =
      periodRows.length > 0
        ? periodRows[periodRows.length - 1].balance
        : openingForPeriod;

    return {
      openingBalance: openingForPeriod,
      rows: periodRows,
      totalCredits: periodCredits,
      totalDebits: periodDebits,
      closingBalance: closingForPeriod,
      aging
    };
  }, [
    selectedSupplier,
    products,
    purchases,
    transactions,
    dbTransactions,
    startDate,
    endDate,
    todayStr,
    dataVersion
  ]);

  const companyName = storeSettings?.name || storeSettings?.storeName || 'Exclusive Mart';
  const companyAddress = storeSettings?.address || 'Karachi, Pakistan';
  const companyPhone = storeSettings?.phone || '';

  const handleExportCSV = () => {
    const headers = ['Date', 'Type', 'Voucher / Ref #', 'Description', 'Debit (Paid)', 'Credit (Billed)', 'Balance'];
    const csvRows = [
      headers.join(','),
      ...statementData.rows.map((r) =>
        [
          formatDate(r.date),
          r.code,
          `"${String(r.ref).replace(/"/g, '""')}"`,
          `"${String(r.detailLines.join(' | ')).replace(/"/g, '""')}"`,
          r.debits,
          r.credits,
          r.balance
        ].join(',')
      )
    ];

    const blob = new Blob([csvRows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `vendor-statement-${selectedSupplier?.name || 'vendor'}-${todayStr}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleExportPDF = () => {
    if (!selectedSupplier) return;

    const accountCode = String(selectedSupplier._id || selectedSupplier.id)
      .slice(-6)
      .toUpperCase();

    downloadStatementPdf({
      fileName: `vendor-statement-${selectedSupplier.name || 'vendor'}-${todayStr}.pdf`,
      title: 'VENDOR STATEMENT',
      companyName,
      companyAddress,
      companyPhone,
      partyLabel: 'VENDOR / SUPPLIER',
      partyName: selectedSupplier.name || 'Supplier',
      partyAddress: selectedSupplier.address || '',
      partyPhone: selectedSupplier.phone || '',
      accountCode,
      startDate,
      endDate,
      summaryBoxes: [
        { label: 'Balance Payable', value: formatPKR(statementData.closingBalance), color: [0.72, 0.11, 0.22] },
        { label: 'Total Billed', value: formatPKR(statementData.totalCredits), color: [0.06, 0.09, 0.16] },
        { label: 'Total Paid', value: formatPKR(statementData.totalDebits), color: [0.05, 0.48, 0.27] }
      ],
      aging: statementData.aging,
      columns: [
        { label: 'Date', width: 64 },
        { label: 'Type', width: 42 },
        { label: 'Voucher / Ref #', width: 96 },
        { label: 'Description (Purchased Items & Payment Details)', width: 226 },
        { label: 'Debit (Paid)', width: 76, align: 'right', accentColor: [0.05, 0.48, 0.27] },
        { label: 'Credit (Billed)', width: 76, align: 'right' },
        { label: 'Balance', width: 82, align: 'right' }
      ],
      openingRow: [
        formatDate(startDate),
        'BalFwd',
        '-',
        'Balance Forward',
        '-',
        '-',
        formatPKR(statementData.openingBalance)
      ],
      rows: statementData.rows.map((r) => [
        formatDate(r.date),
        r.code,
        r.ref,
        r.detailLines,
        r.debits > 0 ? formatPKR(r.debits) : '',
        r.credits > 0 ? formatPKR(r.credits) : '',
        formatPKR(r.balance)
      ]),
      totalsRow: [
        '',
        '',
        '',
        'PERIOD TOTALS & ENDING BALANCE',
        formatPKR(statementData.totalDebits),
        formatPKR(statementData.totalCredits),
        formatPKR(statementData.closingBalance)
      ]
    });
  };

  return (
    <div className="space-y-5 animate-fade-in">
      {/* Controls Bar */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3 pb-3 border-b border-slate-200 dark:border-slate-800 no-print">
        <div>
          <h1 className="text-xl md:text-2xl font-black text-slate-900 dark:text-white tracking-tight flex items-center gap-2">
            <Contact2 className="w-6 h-6 text-indigo-600" /> Vendor Statement
          </h1>
          <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5">
            Statement with purchased items, payment voucher reference, Cash/Bank mode, description, and payable balance.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
          <Button
            variant="primary"
            size="sm"
            icon={PlusCircle}
            onClick={() => setPayModalOpen(true)}
            disabled={!selectedSupplier}
          >
            Record Payment
          </Button>
          <Button variant="outline" size="sm" icon={RefreshCw} onClick={handleRefresh} disabled={isRefreshing}>
            {isRefreshing ? 'Refreshing...' : 'Refresh'}
          </Button>
          <Button variant="outline" size="sm" icon={Download} onClick={handleExportCSV} disabled={!selectedSupplier}>
            Export CSV
          </Button>
          <Button variant="outline" size="sm" icon={FileDown} onClick={handleExportPDF} disabled={!selectedSupplier}>
            Export PDF
          </Button>
          <Button variant="outline" size="sm" icon={Printer} onClick={() => window.print()}>
            Print Statement
          </Button>
        </div>
      </div>

      {/* Filters */}
      <Card className="no-print border-slate-200/80 shadow-sm bg-white dark:bg-slate-900">
        <CardContent className="p-4 grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="space-y-1">
            <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Vendor / Supplier</label>
            <Select
              value={selectedSupplierId}
              onChange={(e) => setSelectedSupplierId(e.target.value)}
            >
              <option value="">Select Supplier...</option>
              {(suppliers || []).map((s) => (
                <option key={s._id || s.id} value={s._id || s.id}>
                  {s.name} {s.city ? `(${s.city})` : ''}
                </option>
              ))}
            </Select>
          </div>

          <div className="space-y-1">
            <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1">
              <Calendar className="w-3 h-3" /> From Date
            </label>
            <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
          </div>

          <div className="space-y-1">
            <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1">
              <Calendar className="w-3 h-3" /> To Date
            </label>
            <Input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
          </div>
        </CardContent>
      </Card>

      {/* Statement Sheet */}
      <div className="bg-white text-slate-900 rounded-xl border border-slate-300 shadow-sm p-6 md:p-8 space-y-6">
        {/* Top Letterhead & Payable Summary Box */}
        <div className="flex flex-col md:flex-row justify-between items-start gap-6 pb-5 border-b border-slate-300">
          <div className="space-y-0.5 text-xs">
            <div className="text-sm font-black uppercase tracking-wide text-slate-900">{companyName}</div>
            <div className="text-slate-600">{companyAddress}</div>
            {companyPhone && <div className="text-slate-600">{companyPhone}</div>}
          </div>

          <div className="text-center space-y-0.5">
            <div className="text-lg font-black tracking-wider uppercase text-slate-900">VENDOR STATEMENT</div>
            <div className="text-xs font-semibold text-slate-600">
              {formatDate(startDate)} — {formatDate(endDate)}
            </div>
            <div className="text-[11px] font-mono text-slate-500">
              Account: {selectedSupplier ? String(selectedSupplier._id || selectedSupplier.id).slice(-6).toUpperCase() : '—'}
            </div>
          </div>

          <div className="w-full md:w-auto border border-slate-400">
            <div className="grid grid-cols-3 bg-slate-200 text-[11px] font-bold text-slate-800 border-b border-slate-400">
              <div className="px-3 py-1.5 border-r border-slate-400 text-center">Balance Payable</div>
              <div className="px-3 py-1.5 border-r border-slate-400 text-center">Total Billed</div>
              <div className="px-3 py-1.5 text-center">Total Paid</div>
            </div>
            <div className="grid grid-cols-3 text-xs font-black tabular-nums bg-white">
              <div className="px-3 py-2 border-r border-slate-400 text-center text-rose-700">
                {formatPKR(statementData.closingBalance)}
              </div>
              <div className="px-3 py-2 border-r border-slate-400 text-center text-slate-800">
                {formatPKR(statementData.totalCredits)}
              </div>
              <div className="px-3 py-2 text-center text-emerald-700">
                {formatPKR(statementData.totalDebits)}
              </div>
            </div>
          </div>
        </div>

        {/* Supplier Info & Aging Buckets Row */}
        <div className="flex flex-col md:flex-row justify-between items-start gap-6">
          <div className="text-xs space-y-0.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Vendor / Supplier</div>
            <div className="text-sm font-black text-slate-900">
              {selectedSupplier?.name || 'No Supplier Selected'}
            </div>
            {selectedSupplier?.address && <div className="text-slate-600">{selectedSupplier.address}</div>}
            {selectedSupplier?.phone && <div className="text-slate-600">{selectedSupplier.phone}</div>}
          </div>

          <div className="w-full md:w-auto border border-slate-400">
            <div className="grid grid-cols-4 bg-slate-200 text-[11px] font-bold text-slate-800 border-b border-slate-400">
              <div className="px-3 py-1 border-r border-slate-400 text-center">0–30</div>
              <div className="px-3 py-1 border-r border-slate-400 text-center">31–60</div>
              <div className="px-3 py-1 border-r border-slate-400 text-center">61–90</div>
              <div className="px-3 py-1 text-center">Over 90</div>
            </div>
            <div className="grid grid-cols-4 text-[11px] font-bold tabular-nums bg-white">
              <div className="px-3 py-1.5 border-r border-slate-400 text-center">{formatPKR(statementData.aging.d0_30)}</div>
              <div className="px-3 py-1.5 border-r border-slate-400 text-center">{formatPKR(statementData.aging.d31_60)}</div>
              <div className="px-3 py-1.5 border-r border-slate-400 text-center">{formatPKR(statementData.aging.d61_90)}</div>
              <div className="px-3 py-1.5 text-center">{formatPKR(statementData.aging.d90_plus)}</div>
            </div>
          </div>
        </div>

        {/* Main Statement Table */}
        <div className="overflow-x-auto border border-slate-400">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-200 text-slate-900 text-[11px] font-bold border-b border-slate-400">
                <th className="p-2 border-r border-slate-400 whitespace-nowrap">Date</th>
                <th className="p-2 border-r border-slate-400 whitespace-nowrap">Type</th>
                <th className="p-2 border-r border-slate-400 whitespace-nowrap">Voucher / Ref #</th>
                <th className="p-2 border-r border-slate-400">Description (Purchased Items &amp; Payment Details)</th>
                <th className="p-2 border-r border-slate-400 text-right whitespace-nowrap">Debit (Paid)</th>
                <th className="p-2 border-r border-slate-400 text-right whitespace-nowrap">Credit (Billed)</th>
                <th className="p-2 text-right whitespace-nowrap">Balance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-300">
              {/* Balance Forward Row */}
              <tr className="bg-slate-50/70">
                <td className="p-2 border-r border-slate-300 whitespace-nowrap">{formatDate(startDate)}</td>
                <td className="p-2 border-r border-slate-300 font-semibold">BalFwd</td>
                <td className="p-2 border-r border-slate-300 font-mono text-slate-500">—</td>
                <td className="p-2 border-r border-slate-300 font-semibold text-slate-800">Balance Forward</td>
                <td className="p-2 border-r border-slate-300 text-right tabular-nums">—</td>
                <td className="p-2 border-r border-slate-300 text-right tabular-nums">—</td>
                <td className="p-2 text-right font-bold tabular-nums">
                  {formatPKR(statementData.openingBalance)}
                </td>
              </tr>

              {statementData.rows.map((row) => (
                <tr key={row.id} className="align-top hover:bg-slate-50/60">
                  <td className="p-2 border-r border-slate-300 whitespace-nowrap">{formatDate(row.date)}</td>
                  <td className="p-2 border-r border-slate-300 font-semibold whitespace-nowrap">{row.code}</td>
                  <td className="p-2 border-r border-slate-300 font-mono text-slate-600 whitespace-nowrap">{row.ref}</td>
                  <td className="p-2 border-r border-slate-300">
                    <div className="space-y-0.5 leading-snug">
                      {row.detailLines.map((line, idx) => (
                        <div
                          key={idx}
                          className={
                            idx === 0
                              ? 'font-bold text-slate-900'
                              : 'text-[11px] text-slate-600 pl-2'
                          }
                        >
                          {line}
                        </div>
                      ))}
                    </div>
                  </td>
                  <td className="p-2 border-r border-slate-300 text-right font-semibold text-emerald-700 tabular-nums whitespace-nowrap">
                    {row.debits > 0 ? formatPKR(row.debits) : ''}
                  </td>
                  <td className="p-2 border-r border-slate-300 text-right font-semibold tabular-nums whitespace-nowrap">
                    {row.credits > 0 ? formatPKR(row.credits) : ''}
                  </td>
                  <td className="p-2 text-right font-bold tabular-nums whitespace-nowrap">
                    {formatPKR(row.balance)}
                  </td>
                </tr>
              ))}

              {statementData.rows.length === 0 && (
                <tr>
                  <td colSpan="7" className="p-6 text-center text-slate-500">
                    {selectedSupplier
                      ? 'No vendor transactions found for the selected period.'
                      : 'Select a supplier to generate statement.'}
                  </td>
                </tr>
              )}
            </tbody>
            <tfoot>
              <tr className="bg-slate-100 font-black border-t-2 border-slate-400 text-xs">
                <td colSpan="4" className="p-2 border-r border-slate-400 text-right uppercase">
                  PERIOD TOTALS &amp; ENDING BALANCE
                </td>
                <td className="p-2 border-r border-slate-400 text-right text-emerald-700 tabular-nums">
                  {formatPKR(statementData.totalDebits)}
                </td>
                <td className="p-2 border-r border-slate-400 text-right tabular-nums">
                  {formatPKR(statementData.totalCredits)}
                </td>
                <td className="p-2 text-right text-slate-900 tabular-nums">
                  {formatPKR(statementData.closingBalance)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {/* Record Supplier Payment Modal */}
      <Modal
        isOpen={payModalOpen}
        onClose={() => setPayModalOpen(false)}
        title={selectedSupplier ? `Record Payment — ${selectedSupplier.name}` : 'Record Payment'}
        size="md"
      >
        <form onSubmit={handleRecordVendorPayment} className="space-y-4">
          <Input
            label="Amount Paid (PKR)"
            type="number"
            min="0.01"
            step="any"
            required
            placeholder="0"
            value={amountPaid}
            onChange={(e) => setAmountPaid(e.target.value)}
          />
          <Select
            label="Payment Method"
            value={paymentMethod}
            onChange={(e) => setPaymentMethod(e.target.value)}
          >
            <option value="Cash">Cash</option>
            <option value="Bank Transfer">Bank Transfer</option>
            <option value="Cheque">Cheque</option>
            <option value="Card">Credit / Debit Card</option>
          </Select>
          <Input
            label="Reference / Transaction No"
            placeholder="e.g. VCH-204 or Bank / Cheque Ref"
            value={referenceNo}
            onChange={(e) => setReferenceNo(e.target.value)}
          />
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            <Button type="button" variant="outline" onClick={() => setPayModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={isPaying}>
              {isPaying ? 'Saving...' : 'Save & Apply Payment'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export default VendorLedger;