import React, { useState, useEffect, useMemo } from 'react';
import { API_BASE_URL } from '../../config/api.js'
import { CheckCircle2, Clock, RefreshCw, X, Save, Landmark } from 'lucide-react';

const getHeaders = () => {
  const token = localStorage.getItem('token');
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token.replace(/^Bearer\s+/i, '').trim()}` } : {})
  };
};

const fmtRs = (num) => `Rs ${Number(num || 0).toLocaleString('en-PK')}`;

export function BankReconciliationModal({ isOpen, initialAccountId, onClose, onReconciled }) {
  const [accounts, setAccounts] = useState([]);
  const [selectedAccountId, setSelectedAccountId] = useState(initialAccountId || '');
  const [statementBalance, setStatementBalance] = useState('0');
  const [statementDate, setStatementDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [notes, setNotes] = useState('');
  const [bookBalance, setBookBalance] = useState(0);
  const [items, setItems] = useState([]);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState(null);

  useEffect(() => {
    if (!isOpen) return;
    setFeedback(null);

    const loadAccounts = async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/bank-reconciliation/accounts`, {
          headers: getHeaders()
        });
        const json = await res.json();
        const list = Array.isArray(json?.data) ? json.data : [];
        setAccounts(list);

        const targetId = initialAccountId || (list[0]?._id ? String(list[0]._id) : '');
        if (targetId) {
          setSelectedAccountId(String(targetId));
        }
      } catch (err) {
        setFeedback({ type: 'error', text: err.message || 'Failed to load bank accounts' });
      }
    };

    loadAccounts();
  }, [isOpen, initialAccountId]);

  useEffect(() => {
    if (!isOpen || !selectedAccountId) return;

    const loadWorkspace = async () => {
      setLoading(true);
      setFeedback(null);
      try {
        const res = await fetch(
          `${API_BASE_URL}/bank-reconciliation/workspace/${selectedAccountId}`,
          { headers: getHeaders() }
        );
        const json = await res.json();
        if (!res.ok || !json.success) {
          throw new Error(json.message || 'Failed to load reconciliation workspace');
        }
        const d = json.data;
        setBookBalance(Number(d.bookBalance || 0));
        setStatementBalance(String(d.statementBalance ?? d.bookBalance ?? 0));
        setStatementDate(
          d.statementDate ? new Date(d.statementDate).toISOString().split('T')[0] : new Date().toISOString().split('T')[0]
        );
        setNotes(d.notes || '');
        setItems(Array.isArray(d.items) ? d.items : []);
        setHistory(Array.isArray(d.history) ? d.history : []);
      } catch (err) {
        setFeedback({ type: 'error', text: err.message });
      } finally {
        setLoading(false);
      }
    };

    loadWorkspace();
  }, [isOpen, selectedAccountId]);

  const toggleItemCleared = (itemKey) => {
    setItems((prev) =>
      prev.map((it) => (it.itemKey === itemKey ? { ...it, cleared: !it.cleared } : it))
    );
  };

  const toggleSelectAll = (checked) => {
    setItems((prev) => prev.map((it) => ({ ...it, cleared: checked })));
  };

  const clearedBalance = useMemo(() => {
    return items
      .filter((it) => it.cleared)
      .reduce((sum, it) => sum + Number(it.amount || 0), 0);
  }, [items]);

  const difference = useMemo(() => {
    const stmt = Number(statementBalance || 0);
    return Number((stmt - clearedBalance).toFixed(2));
  }, [statementBalance, clearedBalance]);

  const handleSave = async (targetStatus) => {
    if (!selectedAccountId) return;
    setSaving(true);
    setFeedback(null);

    try {
      const clearedItemKeys = items.filter((it) => it.cleared).map((it) => it.itemKey);
      const res = await fetch(`${API_BASE_URL}/bank-reconciliation/save`, {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({
          accountId: selectedAccountId,
          statementDate,
          statementBalance: Number(statementBalance),
          clearedItemKeys,
          status: targetStatus,
          notes
        })
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || 'Could not save reconciliation');
      }
      setFeedback({ type: 'success', text: json.message });
      if (onReconciled) {
        onReconciled();
      }
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    } finally {
      setSaving(false);
    }
  };

  if (!isOpen) return null;

  const allCleared = items.length > 0 && items.every((it) => it.cleared);

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400">
              <Landmark size={18} />
            </div>
            <div>
              <h2 className="text-base font-black text-slate-800 dark:text-slate-100">
                Bank Reconciliation Workspace
              </h2>
              <p className="text-xs text-slate-500">
                Match ledger entries against bank statement balance
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-5 flex-1">
          {feedback && (
            <div
              className={`px-4 py-3 rounded-xl text-xs font-semibold border ${
                feedback.type === 'success'
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/30 dark:text-emerald-300 dark:border-emerald-900'
                  : 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/30 dark:text-rose-300 dark:border-rose-900'
              }`}
            >
              {feedback.text}
            </div>
          )}

          {/* Account + Statement Controls */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-400 mb-1">
                Bank Account
              </label>
              <select
                value={selectedAccountId}
                onChange={(e) => setSelectedAccountId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100"
              >
                {accounts.map((acc) => (
                  <option key={acc._id} value={acc._id}>
                    {acc.name} ({acc.code})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-400 mb-1">
                Statement Date
              </label>
              <input
                type="date"
                value={statementDate}
                onChange={(e) => setStatementDate(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-400 mb-1">
                Bank Statement Balance
              </label>
              <input
                type="number"
                step="0.01"
                value={statementBalance}
                onChange={(e) => setStatementBalance(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-bold text-slate-800 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-400 mb-1">
                Notes
              </label>
              <input
                type="text"
                placeholder="e.g. Dec statement match"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-800 dark:text-slate-100"
              />
            </div>
          </div>

          {/* Summary Strip */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70">
              <p className="text-[10px] font-bold uppercase text-slate-400">Book Balance</p>
              <p className="text-base font-black text-slate-800 dark:text-slate-100 mt-0.5">
                {fmtRs(bookBalance)}
              </p>
            </div>
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70">
              <p className="text-[10px] font-bold uppercase text-slate-400">Cleared Items Total</p>
              <p className="text-base font-black text-indigo-600 dark:text-indigo-400 mt-0.5">
                {fmtRs(clearedBalance)}
              </p>
            </div>
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70">
              <p className="text-[10px] font-bold uppercase text-slate-400">Statement Balance</p>
              <p className="text-base font-black text-slate-800 dark:text-slate-100 mt-0.5">
                {fmtRs(statementBalance)}
              </p>
            </div>
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70">
              <p className="text-[10px] font-bold uppercase text-slate-400">Difference</p>
              <p
                className={`text-base font-black mt-0.5 ${
                  Math.abs(difference) <= 0.01
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {fmtRs(difference)}
              </p>
            </div>
          </div>

          {/* Ledger Entries Table */}
          <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="flex items-center justify-between px-4 py-2.5 bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800">
              <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                Ledger Entries ({items.length})
              </span>
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={allCleared}
                  onChange={(e) => toggleSelectAll(e.target.checked)}
                  className="rounded"
                />
                Select All
              </label>
            </div>

            {loading ? (
              <div className="p-8 text-center text-xs text-slate-400">Loading bank entries...</div>
            ) : items.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400">
                No journal or transaction entries found for this bank account.
              </div>
            ) : (
              <div className="max-h-64 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                {items.map((item) => (
                  <label
                    key={item.itemKey}
                    className="flex items-center justify-between px-4 py-2.5 hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <input
                        type="checkbox"
                        checked={Boolean(item.cleared)}
                        onChange={() => toggleItemCleared(item.itemKey)}
                        className="rounded"
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">
                          {item.description}
                        </p>
                        <p className="text-[11px] text-slate-400">
                          {new Date(item.date).toLocaleDateString('en-PK')} · {item.referenceType}
                        </p>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <p
                        className={`text-xs font-extrabold ${
                          item.amount >= 0
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {item.amount >= 0 ? `+${fmtRs(item.amount)}` : `-${fmtRs(Math.abs(item.amount))}`}
                      </p>
                      <p className="text-[10px] text-slate-400">
                        {item.cleared ? 'Cleared' : 'Pending'}
                      </p>
                    </div>
                  </label>
                ))}
              </div>
            )}
          </div>

          {/* Recent History */}
          {history.length > 0 && (
            <div>
              <p className="text-[11px] font-bold uppercase text-slate-400 mb-2">
                Recent Reconciliations
              </p>
              <div className="space-y-1.5">
                {history.slice(0, 4).map((h) => (
                  <div
                    key={h._id}
                    className="flex items-center justify-between px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/40 text-xs"
                  >
                    <span className="font-semibold text-slate-700 dark:text-slate-200">
                      {new Date(h.statementDate).toLocaleDateString('en-PK')} — Stmt: {fmtRs(h.statementBalance)}
                    </span>
                    <span
                      className={`font-bold px-2 py-0.5 rounded-full text-[10px] ${
                        h.status === 'Reconciled'
                          ? 'bg-emerald-100 text-emerald-700'
                          : 'bg-amber-100 text-amber-700'
                      }`}
                    >
                      {h.status} (Diff: {fmtRs(h.difference)})
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-between px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800"
          >
            Close
          </button>
          <div className="flex items-center gap-2.5">
            <button
              disabled={saving}
              onClick={() => handleSave('Draft')}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50"
            >
              <Save size={14} />
              Save Draft
            </button>
            <button
              disabled={saving || Math.abs(difference) > 0.01}
              onClick={() => handleSave('Reconciled')}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-40"
            >
              <CheckCircle2 size={14} />
              Mark Reconciled
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function BankReconciliationWidget({ onOpenAccount }) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchSummary = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE_URL}/bank-reconciliation/accounts`, {
        headers: getHeaders()
      });
      const json = await res.json();
      setRows(Array.isArray(json?.data) ? json.data : []);
    } catch {
      setRows([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSummary();
  }, []);

  const pendingCount = rows.filter((r) => r.status !== 'Reconciled').length;

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-5">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <RefreshCw size={16} className="text-indigo-600" />
          <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">
            Bank Reconciliation
          </h3>
        </div>
        <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800">
          {pendingCount} {pendingCount === 1 ? 'Item Pending' : 'Items Pending'}
        </span>
      </div>

      {loading ? (
        <p className="text-xs text-slate-400 py-4">Loading bank accounts...</p>
      ) : rows.length === 0 ? (
        <p className="text-xs text-slate-400 py-4">No bank accounts configured.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-bold text-slate-400">
                <th className="py-2.5 pr-3">Bank Account</th>
                <th className="py-2.5 px-3">Book Bal</th>
                <th className="py-2.5 px-3">Bank Bal</th>
                <th className="py-2.5 pl-3 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {rows.map((acc) => {
                const isReconciled = acc.status === 'Reconciled';
                return (
                  <tr
                    key={acc._id}
                    onClick={() => onOpenAccount && onOpenAccount(acc._id)}
                    title="Click to reconcile this account"
                    className="cursor-pointer hover:bg-indigo-50/60 dark:hover:bg-indigo-950/20 transition-colors"
                  >
                    <td className="py-3 pr-3 font-bold text-slate-800 dark:text-slate-100">
                      {acc.name}
                    </td>
                    <td className="py-3 px-3 text-slate-600 dark:text-slate-300">
                      {fmtRs(acc.bookBalance)}
                    </td>
                    <td
                      className={`py-3 px-3 font-semibold ${
                        isReconciled ? 'text-slate-700 dark:text-slate-300' : 'text-rose-600'
                      }`}
                    >
                      {fmtRs(acc.bankBalance)}
                    </td>
                    <td className="py-3 pl-3 text-right">
                      <span
                        className={`inline-flex items-center gap-1 font-bold ${
                          isReconciled ? 'text-emerald-600' : 'text-rose-600'
                        }`}
                      >
                        {isReconciled ? <CheckCircle2 size={13} /> : <Clock size={13} />}
                        {acc.status}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
