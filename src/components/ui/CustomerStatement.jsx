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
  UserCheck,
  RefreshCw,
  Download,
  FileDown,
  Printer,
  Calendar,
  PlusCircle
} from 'lucide-react';

export function CustomerStatement() {
  const {
    customers = [],
    products = [],
    sales = [],
    transactions = [],
    storeSettings,
    refreshAllData,
    addToast,
    dataVersion
  } = useApp();

  const todayStr = new Date().toISOString().split('T')[0];
  const firstDayOfMonthStr = new Date(new Date().getFullYear(), new Date().getMonth(), 1)
    .toISOString()
    .split('T')[0];

  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [startDate, setStartDate] = useState(firstDayOfMonthStr);
  const [endDate, setEndDate] = useState(todayStr);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [dbTransactions, setDbTransactions] = useState([]);

  // Receive Payment Modal state matching payments.controller.js payload
  const [receiptModalOpen, setReceiptModalOpen] = useState(false);
  const [amountPaid, setAmountPaid] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('Cash');
  const [referenceNo, setReferenceNo] = useState('');
  const [isSavingReceipt, setIsSavingReceipt] = useState(false);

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
    if (!selectedCustomerId && Array.isArray(customers) && customers.length > 0) {
      setSelectedCustomerId(customers[0]._id || customers[0].id || '');
    }
  }, [customers, selectedCustomerId]);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    try {
      await Promise.allSettled([refreshAllData(), fetchDbTransactions()]);
    } finally {
      setIsRefreshing(false);
    }
  };

  const selectedCustomer = useMemo(() => {
    return (
      (customers || []).find(
        (c) => String(c._id || c.id) === String(selectedCustomerId)
      ) || null
    );
  }, [customers, selectedCustomerId]);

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

  const handleRecordReceipt = async (e) => {
    e.preventDefault();
    if (!selectedCustomer) return;

    const paidVal = Number(amountPaid);
    if (!paidVal || paidVal <= 0) {
      addToast?.('Please enter a valid positive amount', 'error');
      return;
    }

    const custId = selectedCustomer._id || selectedCustomer.id;
    const token = localStorage.getItem('token');
    const headers = token ? { Authorization: `Bearer ${token}` } : {};

    setIsSavingReceipt(true);
    try {
      await axios.post(
        `${API_BASE_URL}/payments/receive-payment`,
        {
          customerId: custId,
          amountPaid: paidVal,
          paymentMethod,
          referenceNo: referenceNo.trim() || undefined
        },
        { headers }
      );
      await Promise.allSettled([refreshAllData(), fetchDbTransactions()]);
      addToast?.(`Payment of ${formatPKR(paidVal)} received via ${paymentMethod}!`, 'success');
      setAmountPaid('');
      setReferenceNo('');
      setPaymentMethod('Cash');
      setReceiptModalOpen(false);
    } catch (err) {
      addToast?.(
        err.response?.data?.message || 'Failed to record customer payment',
        'error'
      );
    } finally {
      setIsSavingReceipt(false);
    }
  };

  const statementData = useMemo(() => {
    const emptyAging = { d0_30: 0, d31_60: 0, d61_90: 0, d90_plus: 0 };

    if (!selectedCustomer) {
      return {
        openingBalance: 0,
        rows: [],
        totalCharges: 0,
        totalCredits: 0,
        closingBalance: 0,
        aging: emptyAging
      };
    }

    const custId = String(selectedCustomer._id || selectedCustomer.id);
    const allEntries = [];
    const aging = { d0_30: 0, d31_60: 0, d61_90: 0, d90_plus: 0 };
    const nowTime = Date.now();
    const dayMs = 1000 * 60 * 60 * 24;

    const sourceTransactions = dbTransactions.length > 0 ? dbTransactions : transactions;

    // Collect actual RECEIVE_PAYMENT transactions for this customer
    const paymentTxns = (sourceTransactions || []).filter((t) => {
      const isPaymentTxn =
        String(t?.type || '').toUpperCase() === 'RECEIVE_PAYMENT' ||
        String(t?.type || '').toLowerCase() === 'receipt';
      if (!isPaymentTxn) return false;

      const tCustId = String(
        typeof t.customer === 'object'
          ? t.customer?._id || t.customer?.id
          : t.customerId || t.customer || ''
      );
      return tCustId === custId;
    });

    const totalRecordedPayments = paymentTxns.reduce(
      (sum, t) => sum + Number(t.totalAmount ?? t.amount ?? 0),
      0
    );

    // 1. Customer sales invoices (Charges) with item lines
    const customerSales = (sales || []).filter((s) => {
      const sCustId = String(
        typeof s.customer === 'object'
          ? s.customer?._id || s.customer?.id
          : s.customerId || s.customer || ''
      );
      if (sCustId !== custId) return false;
      const status = String(s.status || '').toLowerCase();
      return !['void', 'cancelled', 'rejected'].includes(status);
    });

    let totalInvoiceCharges = 0;

    customerSales.forEach((s) => {
      const invoiceTotal = Number(s.grandTotal ?? s.totalAmount ?? s.total ?? s.subTotal ?? 0);
      if (invoiceTotal <= 0) return;

      totalInvoiceCharges += invoiceTotal;

      const rawDate = s.date || s.createdAt || todayStr;
      const dateObj = new Date(rawDate);
      const isoDate = Number.isNaN(dateObj.getTime())
        ? todayStr
        : dateObj.toISOString().split('T')[0];
      const sortTime = Number.isNaN(dateObj.getTime()) ? nowTime : dateObj.getTime();

      const isCreditSale =
        String(s.paymentMethod || '').toLowerCase() === 'credit' ||
        String(s.type || '').toLowerCase() === 'credit';
      const refNo =
        s.invoiceNumber ||
        s.invoiceNo ||
        `INV-${String(s._id || '').slice(-5).toUpperCase()}`;

      let rawItems = Array.isArray(s.items) ? s.items : [];
      if (rawItems.length === 0 && s._id) {
        rawItems = (sourceTransactions || []).filter(
          (t) =>
            String(t?.type || '').toUpperCase() === 'SALE' &&
            String(t?.saleId || '') === String(s._id)
        );
      }

      const itemLines = rawItems.map((it) => {
        const qty = Number(it.quantity ?? it.qty ?? 1);
        const rate = Number(it.price ?? it.unitPrice ?? it.salePrice ?? 0);
        const lineTotal = Number(it.total ?? it.totalAmount ?? qty * rate);
        return `${resolveProductName(it)} — Qty: ${qty} × ${formatPKR(rate)} = ${formatPKR(lineTotal)}`;
      });

      const detailLines = [
        isCreditSale ? 'Credit Invoice' : 'Sale Invoice',
        ...itemLines
      ];

      allEntries.push({
        id: `SALE-${s._id || refNo}`,
        date: isoDate,
        sortTime,
        code: isCreditSale ? 'CHG' : 'SALE',
        ref: refNo,
        detailLines,
        charges: invoiceTotal,
        credits: 0
      });

      // Aging buckets on unpaid/remaining amount
      const remAmt =
        s.remainingAmount !== undefined
          ? Number(s.remainingAmount)
          : Math.max(0, invoiceTotal - Number(s.paidAmount || 0));
      if (remAmt > 0) {
        const ageDays = Math.max(0, Math.floor((nowTime - sortTime) / dayMs));
        if (ageDays <= 30) aging.d0_30 += remAmt;
        else if (ageDays <= 60) aging.d31_60 += remAmt;
        else if (ageDays <= 90) aging.d61_90 += remAmt;
        else aging.d90_plus += remAmt;
      }
    });

    // 2. Payment vouchers from RECEIVE_PAYMENT transactions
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
        `Customer payment received via ${mode}${rawMethodText}`;

      allEntries.push({
        id: `PAY-${t._id || idx}`,
        date: isoDate,
        sortTime,
        code: 'PAY',
        ref: voucherRef,
        detailLines: [
          `Payment Received — ${mode}`,
          `Description: ${descText}`
        ],
        charges: 0,
        credits: paidAmt
      });
    });

    // Derive true opening balance from current customer balance so running balance reconciles cleanly
    const currentCustomerBalance = Number(selectedCustomer.balance ?? 0);
    const derivedOpening =
      currentCustomerBalance - (totalInvoiceCharges - totalRecordedPayments);

    allEntries.sort((a, b) => a.sortTime - b.sortTime);

    let running = derivedOpening;
    const periodRows = [];
    let periodCharges = 0;
    let periodCredits = 0;

    allEntries.forEach((entry) => {
      const beforeStart = startDate && entry.date < startDate;
      const afterEnd = endDate && entry.date > endDate;

      if (beforeStart) {
        running += entry.charges - entry.credits;
        return;
      }

      if (afterEnd) {
        return;
      }

      running += entry.charges - entry.credits;
      periodCharges += entry.charges;
      periodCredits += entry.credits;

      periodRows.push({
        ...entry,
        balance: running
      });
    });

    const openingForPeriod =
      periodRows.length > 0
        ? periodRows[0].balance - (periodRows[0].charges - periodRows[0].credits)
        : derivedOpening +
          allEntries
            .filter((e) => startDate && e.date < startDate)
            .reduce((sum, e) => sum + (e.charges - e.credits), 0);

    const closingForPeriod =
      periodRows.length > 0
        ? periodRows[periodRows.length - 1].balance
        : openingForPeriod;

    return {
      openingBalance: openingForPeriod,
      rows: periodRows,
      totalCharges: periodCharges,
      totalCredits: periodCredits,
      closingBalance: closingForPeriod,
      aging
    };
  }, [
    selectedCustomer,
    products,
    sales,
    transactions,
    dbTransactions,
    startDate,
    endDate,
    todayStr,
    dataVersion
  ]);

  const creditLimitVal = Number(selectedCustomer?.creditLimit || 0);
  const availableCreditLimit = Math.max(0, creditLimitVal - statementData.closingBalance);

  const companyName = storeSettings?.name || storeSettings?.storeName || 'Exclusive Mart';
  const companyAddress = storeSettings?.address || 'Karachi, Pakistan';
  const companyPhone = storeSettings?.phone || '';

  const handleExportCSV = () => {
    const headers = ['Date', 'Type', 'Voucher / Ref #', 'Description', 'Charges', 'Credits', 'Balance'];
    const csvRows = [
      headers.join(','),
      ...statementData.rows.map((r) =>
        [
          formatDate(r.date),
          r.code,
          `"${String(r.ref).replace(/"/g, '""')}"`,
          `"${String(r.detailLines.join(' | ')).replace(/"/g, '""')}"`,
          r.charges,
          r.credits,
          r.balance
        ].join(',')
      )
    ];

    const blob = new Blob([csvRows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `statement-${selectedCustomer?.name || 'customer'}-${todayStr}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleExportPDF = () => {
    if (!selectedCustomer) return;

    const accountCode = String(selectedCustomer._id || selectedCustomer.id)
      .slice(-6)
      .toUpperCase();

    downloadStatementPdf({
      fileName: `customer-statement-${selectedCustomer.name || 'customer'}-${todayStr}.pdf`,
      title: 'STATEMENT',
      companyName,
      companyAddress,
      companyPhone,
      partyLabel: 'BILL TO',
      partyName: selectedCustomer.name || 'Customer',
      partyAddress: selectedCustomer.address || '',
      partyPhone: selectedCustomer.phone || '',
      accountCode,
      startDate,
      endDate,
      summaryBoxes: [
        { label: 'Balance Due', value: formatPKR(statementData.closingBalance), color: [0.72, 0.11, 0.22] },
        { label: 'Credit Limit', value: formatPKR(creditLimitVal), color: [0.06, 0.09, 0.16] },
        { label: 'Available Credit Limit', value: formatPKR(availableCreditLimit), color: [0.05, 0.48, 0.27] }
      ],
      aging: statementData.aging,
      columns: [
        { label: 'Date', width: 64 },
        { label: 'Type', width: 42 },
        { label: 'Voucher / Ref #', width: 96 },
        { label: 'Description (Items & Payment Details)', width: 226 },
        { label: 'Charges', width: 76, align: 'right' },
        { label: 'Credits', width: 76, align: 'right', accentColor: [0.05, 0.48, 0.27] },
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
        r.charges > 0 ? formatPKR(r.charges) : '',
        r.credits > 0 ? formatPKR(r.credits) : '',
        formatPKR(r.balance)
      ]),
      totalsRow: [
        '',
        '',
        '',
        'PERIOD TOTALS & ENDING BALANCE',
        formatPKR(statementData.totalCharges),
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
            <UserCheck className="w-6 h-6 text-indigo-600" /> Customer Statement
          </h1>
          <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5">
            Statement with purchased items, payment voucher reference, Cash/Bank mode, description, and balance.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
          <Button
            variant="primary"
            size="sm"
            icon={PlusCircle}
            onClick={() => setReceiptModalOpen(true)}
            disabled={!selectedCustomer}
          >
            Receive Payment
          </Button>
          <Button variant="outline" size="sm" icon={RefreshCw} onClick={handleRefresh} disabled={isRefreshing}>
            {isRefreshing ? 'Refreshing...' : 'Refresh'}
          </Button>
          <Button variant="outline" size="sm" icon={Download} onClick={handleExportCSV} disabled={!selectedCustomer}>
            Export CSV
          </Button>
          <Button variant="outline" size="sm" icon={FileDown} onClick={handleExportPDF} disabled={!selectedCustomer}>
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
            <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Customer</label>
            <Select
              value={selectedCustomerId}
              onChange={(e) => setSelectedCustomerId(e.target.value)}
            >
              <option value="">Select Customer...</option>
              {(customers || []).map((c) => (
                <option key={c._id || c.id} value={c._id || c.id}>
                  {c.name} {c.phone ? `(${c.phone})` : ''}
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
        {/* Top Letterhead & Balance Summary Box */}
        <div className="flex flex-col md:flex-row justify-between items-start gap-6 pb-5 border-b border-slate-300">
          <div className="space-y-0.5 text-xs">
            <div className="text-sm font-black uppercase tracking-wide text-slate-900">{companyName}</div>
            <div className="text-slate-600">{companyAddress}</div>
            {companyPhone && <div className="text-slate-600">{companyPhone}</div>}
          </div>

          <div className="text-center space-y-0.5">
            <div className="text-lg font-black tracking-wider uppercase text-slate-900">STATEMENT</div>
            <div className="text-xs font-semibold text-slate-600">
              {formatDate(startDate)} — {formatDate(endDate)}
            </div>
            <div className="text-[11px] font-mono text-slate-500">
              Account: {selectedCustomer ? String(selectedCustomer._id || selectedCustomer.id).slice(-6).toUpperCase() : '—'}
            </div>
          </div>

          <div className="w-full md:w-auto border border-slate-400">
            <div className="grid grid-cols-3 bg-slate-200 text-[11px] font-bold text-slate-800 border-b border-slate-400">
              <div className="px-3 py-1.5 border-r border-slate-400 text-center">Balance Due</div>
              <div className="px-3 py-1.5 border-r border-slate-400 text-center">Credit Limit</div>
              <div className="px-3 py-1.5 text-center">Available Credit Limit</div>
            </div>
            <div className="grid grid-cols-3 text-xs font-black tabular-nums bg-white">
              <div className="px-3 py-2 border-r border-slate-400 text-center text-rose-700">
                {formatPKR(statementData.closingBalance)}
              </div>
              <div className="px-3 py-2 border-r border-slate-400 text-center text-slate-800">
                {formatPKR(creditLimitVal)}
              </div>
              <div className="px-3 py-2 text-center text-emerald-700">
                {formatPKR(availableCreditLimit)}
              </div>
            </div>
          </div>
        </div>

        {/* Customer Address & Aging Buckets Row */}
        <div className="flex flex-col md:flex-row justify-between items-start gap-6">
          <div className="text-xs space-y-0.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Bill To</div>
            <div className="text-sm font-black text-slate-900">
              {selectedCustomer?.name || 'No Customer Selected'}
            </div>
            {selectedCustomer?.address && <div className="text-slate-600">{selectedCustomer.address}</div>}
            {selectedCustomer?.phone && <div className="text-slate-600">{selectedCustomer.phone}</div>}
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
                <th className="p-2 border-r border-slate-400">Description (Items &amp; Payment Details)</th>
                <th className="p-2 border-r border-slate-400 text-right whitespace-nowrap">Charges</th>
                <th className="p-2 border-r border-slate-400 text-right whitespace-nowrap">Credits</th>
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
                  <td className="p-2 border-r border-slate-300 text-right font-semibold tabular-nums whitespace-nowrap">
                    {row.charges > 0 ? formatPKR(row.charges) : ''}
                  </td>
                  <td className="p-2 border-r border-slate-300 text-right font-semibold text-emerald-700 tabular-nums whitespace-nowrap">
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
                    {selectedCustomer
                      ? 'No statement transactions found for the selected period.'
                      : 'Select a customer to generate statement.'}
                  </td>
                </tr>
              )}
            </tbody>
            <tfoot>
              <tr className="bg-slate-100 font-black border-t-2 border-slate-400 text-xs">
                <td colSpan="4" className="p-2 border-r border-slate-400 text-right uppercase">
                  PERIOD TOTALS &amp; ENDING BALANCE
                </td>
                <td className="p-2 border-r border-slate-400 text-right tabular-nums">
                  {formatPKR(statementData.totalCharges)}
                </td>
                <td className="p-2 border-r border-slate-400 text-right text-emerald-700 tabular-nums">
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

      {/* Receive Payment Modal */}
      <Modal
        isOpen={receiptModalOpen}
        onClose={() => setReceiptModalOpen(false)}
        title={selectedCustomer ? `Receive Payment — ${selectedCustomer.name}` : 'Receive Payment'}
        size="md"
      >
        <form onSubmit={handleRecordReceipt} className="space-y-4">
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
            placeholder="e.g. VCH-102 or Bank / Cheque Ref"
            value={referenceNo}
            onChange={(e) => setReferenceNo(e.target.value)}
          />
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            <Button type="button" variant="outline" onClick={() => setReceiptModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={isSavingReceipt}>
              {isSavingReceipt ? 'Saving...' : 'Save & Apply Payment'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export default CustomerStatement;