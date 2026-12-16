import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { API_BASE_URL } from '../../config/api';

const PaySupplierForm = () => {
  const [formData, setFormData] = useState({
    supplierId: '',
    amountPaid: '',
    paymentMethod: 'Cash',
    referenceNo: ''
  });

  const [suppliers, setSuppliers] = useState([]);
  const [unpaidBills, setUnpaidBills] = useState([]);
  const [loadingBills, setLoadingBills] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState({ type: '', text: '' });

  const getAuthHeaders = () => {
    const token = localStorage.getItem('token');
    return token ? { Authorization: `Bearer ${token}` } : {};
  };

  useEffect(() => {
    const fetchSuppliers = async () => {
      try {
        const response = await axios.get(`${API_BASE_URL}/suppliers`, {
          headers: getAuthHeaders()
        });
        const actualData = response.data.data || response.data.suppliers || response.data;
        setSuppliers(Array.isArray(actualData) ? actualData : []);
      } catch (err) {
        console.error('Error fetching suppliers:', err);
      }
    };
    fetchSuppliers();
  }, []);

  const fetchUnpaidBills = async (suppId) => {
    if (!suppId) {
      setUnpaidBills([]);
      return;
    }

    try {
      setLoadingBills(true);
      const response = await axios.get(`${API_BASE_URL}/purchases`, {
        headers: getAuthHeaders()
      });
      const allPurchases = Array.isArray(response.data)
        ? response.data
        : (response.data.data || []);

      const filtered = allPurchases.filter((po) => {
        const poSupplierId = typeof po.supplier === 'object' ? po.supplier?._id : po.supplier;
        const total = Number(po.totalAmount || 0);
        const paid = Number(po.paidAmount || 0);
        const due = po.remainingAmount !== undefined ? Number(po.remainingAmount) : Math.max(0, total - paid);
        return (
          String(poSupplierId) === String(suppId) &&
          ['Approved', 'Received'].includes(po.status) &&
          po.paymentStatus !== 'Paid' &&
          due > 0
        );
      });

      setUnpaidBills(filtered);
    } catch (err) {
      console.error('Error fetching unpaid bills:', err);
      setUnpaidBills([]);
    } finally {
      setLoadingBills(false);
    }
  };

  const handleSupplierChange = async (e) => {
    const suppId = e.target.value;
    setFormData((prev) => ({ ...prev, supplierId: suppId }));
    setMessage({ type: '', text: '' });
    await fetchUnpaidBills(suppId);
  };

  const handleChange = (e) => {
    setFormData((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const selectedSupplier = suppliers.find((s) => String(s._id) === String(formData.supplierId));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setMessage({ type: '', text: '' });

    if (!formData.supplierId || !formData.amountPaid || !formData.paymentMethod) {
      setMessage({ type: 'error', text: 'Please fill all required fields.' });
      return;
    }

    try {
      setSubmitting(true);
      const response = await axios.post(
        `${API_BASE_URL}/payments/pay-supplier`,
        {
          supplierId: formData.supplierId,
          amountPaid: Number(formData.amountPaid),
          paymentMethod: formData.paymentMethod,
          referenceNo: formData.referenceNo.trim() || undefined
        },
        { headers: getAuthHeaders() }
      );

      setMessage({
        type: 'success',
        text: response.data.message || 'Supplier payment recorded successfully!'
      });

      const currentSupplierId = formData.supplierId;
      setFormData({
        supplierId: currentSupplierId,
        amountPaid: '',
        paymentMethod: 'Cash',
        referenceNo: ''
      });

      const suppRes = await axios.get(`${API_BASE_URL}/suppliers`, {
        headers: getAuthHeaders()
      });
      const suppList = suppRes.data.data || suppRes.data.suppliers || suppRes.data;
      if (Array.isArray(suppList)) {
        setSuppliers(suppList);
      }

      await fetchUnpaidBills(currentSupplierId);
    } catch (err) {
      setMessage({
        type: 'error',
        text: err.response?.data?.message || 'Something went wrong!'
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto my-6 p-6 bg-white dark:bg-slate-900 rounded-2xl shadow-lg border border-slate-200 dark:border-slate-800 transition-colors">
      <h2 className="text-xl font-bold mb-5 text-slate-800 dark:text-slate-100">Pay Supplier Bill</h2>

      {message.text && (
        <div
          className={`p-3 mb-4 rounded-lg font-medium text-sm ${
            message.type === 'error'
              ? 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800'
              : 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
          }`}
        >
          {message.text}
        </div>
      )}

      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <div>
          <label className="block mb-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
            Select Supplier:
          </label>
          <select
            name="supplierId"
            value={formData.supplierId}
            onChange={handleSupplierChange}
            className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-sm focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-colors"
          >
            <option value="">-- Choose Supplier --</option>
            {suppliers.map((supp) => (
              <option key={supp._id} value={supp._id}>
                {supp.name}
              </option>
            ))}
          </select>
          {selectedSupplier && (
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Current Payable Balance:{' '}
              <span className="font-bold text-rose-600 dark:text-rose-400">
                Rs. {Number(selectedSupplier.balance || 0).toLocaleString()}
              </span>
            </p>
          )}
        </div>

        <div>
          <label className="block mb-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
            Amount Paid:
          </label>
          <input
            type="number"
            name="amountPaid"
            value={formData.amountPaid}
            onChange={handleChange}
            placeholder="Enter total amount paid (e.g. 50000)"
            min="0.01"
            step="any"
            className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-sm focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-colors"
          />
        </div>

        <div>
          <label className="block mb-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
            Payment Method:
          </label>
          <select
            name="paymentMethod"
            value={formData.paymentMethod}
            onChange={handleChange}
            className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-sm focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-colors"
          >
            <option value="Cash">Cash</option>
            <option value="Bank Transfer">Bank Transfer</option>
            <option value="Cheque">Cheque</option>
            <option value="Card">Credit / Debit Card</option>
          </select>
        </div>

        <div>
          <label className="block mb-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
            Reference / Cheque / Transaction No:
          </label>
          <input
            type="text"
            name="referenceNo"
            value={formData.referenceNo}
            onChange={handleChange}
            placeholder="Enter Bank Ref / Cheque No / Transaction ID"
            className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-sm focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-colors"
          />
        </div>

        <div className="mt-2">
          <h3 className="text-sm font-semibold mb-2 text-slate-700 dark:text-slate-300">
            Pending Bills (FIFO Allocation)
          </h3>
          {loadingBills ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">Loading bills...</p>
          ) : unpaidBills.length === 0 ? (
            <p className="text-sm text-slate-400 dark:text-slate-500 italic">
              No pending bills found for this supplier.
            </p>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
              <table className="w-full text-left text-xs text-slate-700 dark:text-slate-300">
                <thead>
                  <tr className="bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-700">
                    <th className="p-2.5 font-semibold">PO #</th>
                    <th className="p-2.5 font-semibold">Date</th>
                    <th className="p-2.5 font-semibold">Total Amount</th>
                    <th className="p-2.5 font-semibold">Due Amount</th>
                    <th className="p-2.5 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {unpaidBills.map((bill) => {
                    const total = Number(bill.totalAmount || 0);
                    const paid = Number(bill.paidAmount || 0);
                    const due = bill.remainingAmount !== undefined
                      ? Number(bill.remainingAmount)
                      : Math.max(0, total - paid);

                    return (
                      <tr key={bill._id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                        <td className="p-2.5">
                          {bill.poNumber || `PO-${String(bill._id).slice(-5).toUpperCase()}`}
                        </td>
                        <td className="p-2.5">
                          {bill.date ? new Date(bill.date).toLocaleDateString() : '-'}
                        </td>
                        <td className="p-2.5">{total}</td>
                        <td className="p-2.5 font-bold text-rose-600 dark:text-rose-400">{due}</td>
                        <td className="p-2.5">{bill.paymentStatus || bill.status}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="w-full py-3 mt-3 bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-400 text-white rounded-lg font-bold text-sm shadow-md transition-colors cursor-pointer"
        >
          {submitting ? 'Processing Payment...' : 'Save & Apply Payment'}
        </button>
      </form>
    </div>
  );
};

export default PaySupplierForm;