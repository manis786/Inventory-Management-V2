import React, { useState, useEffect } from 'react';
import api from '../../config/api';
import { X, Building2, CheckCircle2 } from 'lucide-react';
import toast from 'react-hot-toast';

const INITIAL_FORM_STATE = {
  name: '',
  code: '',
  level: 1,
  type: 'Asset',
  isGroup: true,
  parent: ''
};

export const AccountModal = ({ isOpen, onClose, onRefresh }) => {
  const [formData, setFormData] = useState(INITIAL_FORM_STATE);
  const [parentOptions, setParentOptions] = useState([]);

  useEffect(() => {
    if (!isOpen) return;

    const fetchParents = async () => {
      if (formData.level === 1) {
        setParentOptions([]);
        return;
      }

      const targetLevel = formData.level - 1; // L2 -> parent L1, L3 -> parent L2, L4 -> parent L3

      try {
        const response = await api.get(`/finance/coa/parent-groups?level=${targetLevel}`);
        if (response.data.success) {
          setParentOptions(response.data.data || []);
        }
      } catch (err) {
        console.error('Failed to fetch parent groups', err);
        toast.error('Failed to load parent hierarchy options');
      }
    };

    fetchParents();
  }, [isOpen, formData.level]);

  const handleLevelChange = (newLevel) => {
    const isAutoCodedChild = newLevel > 1;
    setFormData((prev) => ({
      ...prev,
      level: newLevel,
      parent: '',
      code: isAutoCodedChild ? 'AUTO-GENERATED' : '',
      isGroup: newLevel === 4 ? false : true
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const { name, code, level, type, isGroup, parent } = formData;
    const trimmedName = name.trim();

    if (!trimmedName || (level === 1 && !code.trim())) {
      toast.error('Please fill all required fields');
      return;
    }

    if (level > 1 && !parent) {
      toast.error(`Please select a parent group for Level ${level} Account`);
      return;
    }

    try {
      const payload = {
        name: trimmedName,
        level,
        type,
        isGroup: level === 4 ? false : Boolean(isGroup),
        parent: level === 1 ? null : parent
      };

      if (level === 1) {
        payload.code = code.trim();
      }

      const response = await api.post('/finance/coa/add', payload);
      if (response.data.success) {
        toast.success(`Level ${level} account successfully created!`);
        setFormData(INITIAL_FORM_STATE);
        onRefresh();
        onClose();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to create account');
    }
  };

  if (!isOpen) return null;

  const isChildLevel = formData.level > 1;
  const isLevel4 = formData.level === 4;

  const parentLabelMap = {
    2: 'Sub Account Of (Level 1 Main Head)',
    3: 'Sub Account Of (Level 2 Control Account)',
    4: 'Sub Account Of (Level 3 Sub-Control Group)'
  };

  return (
    <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div className="bg-white w-full max-w-lg rounded-3xl shadow-2xl overflow-hidden border border-slate-100">
        {/* Header */}
        <div className="bg-slate-50 px-6 py-4 flex justify-between items-center border-b border-slate-100">
          <h3 className="font-black text-slate-800 flex items-center gap-2">
            <Building2 size={18} className="text-indigo-600" />
            Create New Account Ledger
          </h3>
          <button onClick={onClose} className="p-1 hover:bg-slate-200 rounded-full transition" type="button">
            <X size={18} />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                Hierarchy Level
              </label>
              <select
                className="w-full bg-slate-50 border-none rounded-xl p-3 text-sm font-medium outline-none focus:ring-2 focus:ring-indigo-500"
                value={formData.level}
                onChange={(e) => handleLevelChange(parseInt(e.target.value, 10))}
              >
                <option value={1}>Level 1: Main Group</option>
                <option value={2}>Level 2: Control Account</option>
                <option value={3}>Level 3: Sub-Control Group</option>
                <option value={4}>Level 4: Posting / Leaf Account</option>
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                Account Type
              </label>
              <select
                className={`w-full bg-slate-50 border-none rounded-xl p-3 text-sm font-medium outline-none focus:ring-2 focus:ring-indigo-500 ${
                  isChildLevel ? 'opacity-60 cursor-not-allowed' : ''
                }`}
                value={formData.type}
                onChange={(e) => setFormData({ ...formData, type: e.target.value })}
                disabled={isChildLevel}
              >
                {['Asset', 'Liability', 'Equity', 'Revenue', 'Expense'].map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Dynamic Parent Dropdown for Levels 2, 3, and 4 */}
          {isChildLevel && (
            <div>
              <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                {parentLabelMap[formData.level]}
              </label>
              <select
                className="w-full bg-slate-50 border-none rounded-xl p-3 text-sm outline-none focus:ring-2 focus:ring-indigo-500 text-indigo-900 font-bold"
                value={formData.parent}
                onChange={(e) => {
                  const selectedParent = parentOptions.find((p) => p._id === e.target.value);
                  setFormData({
                    ...formData,
                    parent: e.target.value,
                    type: selectedParent ? selectedParent.type : formData.type
                  });
                }}
              >
                <option value="">Select Parent Head...</option>
                {parentOptions.map((parent) => (
                  <option key={parent._id} value={parent._id}>
                    {parent.code} - {parent.name} ({parent.type})
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Name */}
          <div>
            <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
              Account Title
            </label>
            <input
              className="w-full bg-slate-50 border-none rounded-xl p-3 text-sm outline-none focus:ring-2 focus:ring-indigo-500"
              placeholder={
                isLevel4
                  ? 'e.g., HBL Current Account'
                  : formData.level === 3
                    ? 'e.g., Bank & Cash Ledgers'
                    : 'e.g., Current Assets'
              }
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
            />
          </div>

          {/* Code */}
          <div>
            <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
              Account Code
            </label>
            <input
              className={`w-full bg-slate-50 border-none rounded-xl p-3 text-sm font-mono outline-none focus:ring-2 focus:ring-indigo-500 ${
                isChildLevel ? 'bg-slate-100 text-slate-400 font-bold' : ''
              }`}
              placeholder={isChildLevel ? 'System Defined Code' : 'e.g., 1000'}
              value={isChildLevel ? 'AUTO-GENERATED BY SYSTEM' : formData.code}
              onChange={(e) => setFormData({ ...formData, code: e.target.value })}
              disabled={isChildLevel}
            />
          </div>

          {/* Group Toggle (Locked to false on Level 4) */}
          <div
            className={`flex items-center gap-3 p-3 rounded-xl ${
              isLevel4 ? 'bg-slate-100 opacity-70 cursor-not-allowed' : 'bg-indigo-50 cursor-pointer'
            }`}
            onClick={() => {
              if (!isLevel4) {
                setFormData((prev) => ({ ...prev, isGroup: !prev.isGroup }));
              }
            }}
          >
            <input
              type="checkbox"
              checked={isLevel4 ? false : formData.isGroup}
              disabled={isLevel4}
              className="w-4 h-4 text-indigo-600 rounded"
              readOnly
            />
            <span className="text-xs font-bold text-indigo-900">
              {isLevel4
                ? 'Level 4 is a Posting / Leaf Account (Sub-accounts not allowed)'
                : 'Set as Group Account (Allow sub-accounts)'}
            </span>
          </div>

          <button
            type="submit"
            className="w-full bg-indigo-600 hover:bg-indigo-700 text-white py-3 rounded-xl font-bold text-sm shadow-lg shadow-indigo-200 transition-all flex items-center justify-center gap-2"
          >
            <CheckCircle2 size={16} /> Save New Account
          </button>
        </form>
      </div>
    </div>
  );
};