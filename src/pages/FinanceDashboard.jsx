import React, { useState, useEffect } from 'react';
import { BankReconciliationModal, BankReconciliationWidget } from '../components/modal/BankReconciliationModal';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell
} from 'recharts';
import {
  ArrowUpCircle, ArrowDownCircle, Landmark, Wallet,
  Download, CreditCard, FileText
} from 'lucide-react';

import axios from 'axios';
import { API_BASE_URL } from '../config/api';

// Apne alag se banaye hue components import kar liye
import ReceivePaymentForm from '../components/ui/ReceivePaymentForm';
import PaySupplierForm from '../components/ui/PaySupplierForm';
import VoucherForm from '../components/ui/VoucherForm';

const iconMap = {
  'Receivables': ArrowUpCircle,
  'Payables': ArrowDownCircle,
  'Cash Balance': Wallet,
  'Bank Balance': Landmark
};

const getAuthHeaders = () => {
  const token = localStorage.getItem('token');
  if (!token) return {};
  const cleanToken = String(token).replace(/^Bearer\s+/i, '').trim();
  if (!cleanToken || cleanToken === 'null' || cleanToken === 'undefined') return {};
  return { Authorization: `Bearer ${cleanToken}` };
};

export const FinanceDashboard = () => {
  const [showPaymentForm, setShowPaymentForm] = useState(false);
  const [showSupplierPaymentForm, setShowSupplierPaymentForm] = useState(false);
  const [showVoucherForm, setShowVoucherForm] = useState(false);
  const [loading, setLoading] = useState(true);

  // Bank Reconciliation state
  const [reconOpen, setReconOpen] = useState(false);
  const [reconAccountId, setReconAccountId] = useState('');
  const [reconRefreshKey, setReconRefreshKey] = useState(0);

  const [stats, setStats] = useState([
    { label: 'Receivables', value: 'Rs 0', icon: ArrowUpCircle, color: 'text-emerald-600' },
    { label: 'Payables', value: 'Rs 0', icon: ArrowDownCircle, color: 'text-rose-600' },
    { label: 'Cash Balance', value: 'Rs 0', icon: Wallet, color: 'text-indigo-600' },
    { label: 'Bank Balance', value: 'Rs 0', icon: Landmark, color: 'text-blue-600' },
  ]);
  const [profitData, setProfitData] = useState([
    { name: 'Revenue', value: 0 },
    { name: 'Expense', value: 0 },
    { name: 'Net Profit', value: 0 }
  ]);

  const fetchSummary = async () => {
    try {
      setLoading(true);
      const res = await axios.get(`${API_BASE_URL}/reports/finance-summary`, {
        headers: getAuthHeaders()
      });
      if (res.data?.success && res.data?.data) {
        const d = res.data.data;
        if (d.stats) {
          setStats(d.stats.map(s => ({
            ...s,
            value: `Rs ${Number(s.value || 0).toLocaleString()}`,
            icon: iconMap[s.label] || Wallet
          })));
        }
        if (d.profitData) {
          setProfitData(d.profitData);
        }
      }
    } catch (err) {
      console.error("Finance Summary Error:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSummary();
  }, []);

  return (
    <div className="p-8 bg-slate-50 min-h-screen font-sans">
      {/* Header */}
      <div className="flex justify-between items-center mb-8">
        <div>
          <h1 className="text-2xl font-black text-slate-800">Financial Overview</h1>
          <p className="text-slate-500 text-sm">Welcome back, check your real-time ERP status.</p>
        </div>
        <div className="flex items-center gap-3 flex-wrap">
          {/* Voucher Entry Toggle Button */}
          <button
            onClick={() => {
              setShowVoucherForm(!showVoucherForm);
              setShowPaymentForm(false);
              setShowSupplierPaymentForm(false);
            }}
            className="flex items-center gap-2 bg-indigo-600 text-white px-5 py-2.5 rounded-xl font-bold text-sm hover:bg-indigo-700 transition"
          >
            <FileText size={16} /> {showVoucherForm ? 'Close Voucher Form' : 'New Voucher Entry'}
          </button>

          {/* Receive Payment Toggle Button */}
          <button
            onClick={() => {
              setShowPaymentForm(!showPaymentForm);
              setShowVoucherForm(false);
              setShowSupplierPaymentForm(false);
            }}
            className="flex items-center gap-2 bg-emerald-600 text-white px-5 py-2.5 rounded-xl font-bold text-sm hover:bg-emerald-700 transition"
          >
            <CreditCard size={16} /> {showPaymentForm ? 'Close Payment Form' : 'Receive Payment'}
          </button>

          {/* Pay Supplier Toggle Button */}
          <button
            onClick={() => {
              setShowSupplierPaymentForm(!showSupplierPaymentForm);
              setShowPaymentForm(false);
              setShowVoucherForm(false);
            }}
            className="flex items-center gap-2 bg-rose-600 text-white px-5 py-2.5 rounded-xl font-bold text-sm hover:bg-rose-700 transition"
          >
            <CreditCard size={16} /> {showSupplierPaymentForm ? 'Close Supplier Payment' : 'Pay Supplier'}
          </button>

          <button className="flex items-center gap-2 bg-slate-800 text-white px-5 py-2.5 rounded-xl font-bold text-sm hover:bg-slate-900 transition">
            <Download size={16} /> Export Reports
          </button>
        </div>
      </div>

      {/* Voucher Form Section */}
      {showVoucherForm && (
        <div className="mb-8 bg-white p-6 rounded-3xl shadow-sm border border-slate-100">
          <VoucherForm />
        </div>
      )}

      {/* Receive Payment Section */}
      {showPaymentForm && (
        <div className="mb-8 bg-white p-6 rounded-3xl shadow-sm border border-slate-100">
          <ReceivePaymentForm />
        </div>
      )}

      {/* Pay Supplier Section */}
      {showSupplierPaymentForm && (
        <div className="mb-8 bg-white p-6 rounded-3xl shadow-sm border border-slate-100">
          <PaySupplierForm />
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-4 gap-6 mb-8">
        {stats.map(({ label, value, icon: Icon, color }, i) => (
          <div key={i} className="bg-white p-6 rounded-3xl shadow-sm border border-slate-100 flex items-center gap-5">
            <div className={`p-4 rounded-2xl bg-slate-100 ${color}`}><Icon size={24} /></div>
            <div>
              <p className="text-[11px] uppercase font-bold text-slate-400 tracking-wider">{label}</p>
              <p className="text-lg font-black text-slate-800">{value}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Main Content Grid */}
      <div className="grid grid-cols-3 gap-6">
        {/* Profit vs Expense */}
        <div className="bg-white p-8 rounded-3xl shadow-sm border border-slate-100">
          <h3 className="font-bold text-slate-800 mb-6">Profit vs Expenses</h3>
          <ResponsiveContainer width="100%" height={250}>
            <BarChart data={profitData}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="name" fontSize={12} />
              <Tooltip />
              <Bar dataKey="value" radius={[10, 10, 0, 0]}>
                {profitData.map((e, i) => <Cell key={i} fill={i === 0 ? '#10b981' : '#f43f5e'} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* Clickable Bank Reconciliation Widget */}
        <div className="col-span-2">
          <BankReconciliationWidget
            key={reconRefreshKey}
            onOpenAccount={(accountId) => {
              setReconAccountId(accountId);
              setReconOpen(true);
            }}
          />
        </div>
      </div>

      {/* Bank Reconciliation Modal */}
      <BankReconciliationModal
        isOpen={reconOpen}
        initialAccountId={reconAccountId}
        onClose={() => setReconOpen(false)}
        onReconciled={() => {
          setReconRefreshKey((k) => k + 1);
          fetchSummary();
        }}
      />
    </div>
  );
};