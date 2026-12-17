import React, { useState, useEffect, useCallback } from 'react';
import api from '../../config/api';

const getFirstDayOfMonth = () => {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), 1).toISOString().slice(0, 10);
};

const getToday = () => new Date().toISOString().slice(0, 10);

const GROUP_DIVIDER = '3px solid #0f172a';

export default function TrialBalance() {
  const [tableRows, setTableRows] = useState([]);
  const [grandTotals, setGrandTotals] = useState({
    openingDebit: 0,
    openingCredit: 0,
    periodDebit: 0,
    periodCredit: 0,
    closingDebit: 0,
    closingCredit: 0
  });
  const [fromDate, setFromDate] = useState(getFirstDayOfMonth);
  const [toDate, setToDate] = useState(getToday);
  const [loading, setLoading] = useState(true);
  const [hideZero, setHideZero] = useState(true);

  const fetchReport = useCallback(async () => {
    try {
      setLoading(true);
      const res = await api.get('/reports/trial-balance', {
        params: { fromDate, toDate, hideZero }
      });

      if (res.data && res.data.success) {
        setTableRows(res.data.data.rows || []);
        setGrandTotals(
          res.data.data.grandTotals || {
            openingDebit: 0,
            openingCredit: 0,
            periodDebit: 0,
            periodCredit: 0,
            closingDebit: 0,
            closingCredit: 0
          }
        );
      }
    } catch (err) {
      console.error('Error loading trial balance:', err);
    } finally {
      setLoading(false);
    }
  }, [fromDate, toDate, hideZero]);

  useEffect(() => {
    fetchReport();
  }, [fetchReport]);

  const formatMoney = (val, isHeader = false) => {
    if (isHeader || val === null || val === undefined || Number.isNaN(Number(val))) return '';
    const num = Number(val);
    if (Math.abs(num) < 0.005) return '-';
    return num.toLocaleString('en-PK', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  };

  const closingDebitTotal = Number(grandTotals.closingDebit || 0);
  const closingCreditTotal = Number(grandTotals.closingCredit || 0);
  const closingDiff = closingDebitTotal - closingCreditTotal;

  return (
    <div style={{ padding: '24px', fontFamily: 'Segoe UI, sans-serif', backgroundColor: '#f8fafc', minHeight: '100vh' }}>
      <div style={{ maxWidth: '1360px', margin: '0 auto', backgroundColor: '#fff', padding: '24px', borderRadius: '8px', border: '1px solid #cbd5e1', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '16px', marginBottom: '20px' }}>
          <div>
            <h2 style={{ color: '#0f172a', fontSize: '20px', fontWeight: 'bold', margin: 0 }}>Trial Balance Report</h2>
            <p style={{ color: '#64748b', fontSize: '12px', margin: '4px 0 0 0' }}>
              Opening Balance, Current Period &amp; Closing Balance ({fromDate} to {toDate})
            </p>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', alignItems: 'center' }}>
            <label style={{ fontSize: '12px', color: '#334155', fontWeight: '600', display: 'flex', alignItems: 'center', gap: '6px' }}>
              From:
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                style={{ padding: '6px 8px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '12px' }}
              />
            </label>

            <label style={{ fontSize: '12px', color: '#334155', fontWeight: '600', display: 'flex', alignItems: 'center', gap: '6px' }}>
              To:
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                style={{ padding: '6px 8px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '12px' }}
              />
            </label>

            <label style={{ fontSize: '13px', color: '#334155', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px', fontWeight: '500' }}>
              <input
                type="checkbox"
                checked={hideZero}
                onChange={(e) => setHideZero(e.target.checked)}
                style={{ cursor: 'pointer', width: '16px', height: '16px' }}
              />
              Hide Zero
            </label>

            <button
              onClick={fetchReport}
              style={{
                backgroundColor: '#0f172a',
                color: '#fff',
                border: 'none',
                padding: '8px 14px',
                borderRadius: '6px',
                fontSize: '13px',
                cursor: 'pointer',
                fontWeight: '600'
              }}
            >
              Refresh
            </button>
          </div>
        </div>

        {loading ? (
          <div style={{ textAlign: 'center', padding: '40px', color: '#64748b' }}>Loading report...</div>
        ) : (
          <>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', border: '2px solid #0f172a', minWidth: '1020px' }}>
                <thead>
                  <tr style={{ backgroundColor: '#0f172a', color: '#fff', fontSize: '12px' }}>
                    <th rowSpan="2" style={{ padding: '10px', textAlign: 'left', width: '115px', borderRight: '1px solid #334155', borderBottom: '1px solid #334155' }}>Code</th>
                    <th rowSpan="2" style={{ padding: '10px', textAlign: 'left', borderRight: GROUP_DIVIDER, borderBottom: '1px solid #334155' }}>Account Description</th>
                    <th colSpan="2" style={{ padding: '8px', textAlign: 'center', borderRight: GROUP_DIVIDER, borderBottom: '1px solid #334155', backgroundColor: '#1e293b' }}>Opening Balance</th>
                    <th colSpan="2" style={{ padding: '8px', textAlign: 'center', borderRight: GROUP_DIVIDER, borderBottom: '1px solid #334155', backgroundColor: '#334155' }}>Current Period</th>
                    <th colSpan="2" style={{ padding: '8px', textAlign: 'center', borderBottom: '1px solid #334155', backgroundColor: '#0f172a', fontWeight: 'bold' }}>Closing Balance</th>
                  </tr>
                  <tr style={{ backgroundColor: '#1e293b', color: '#e2e8f0', fontSize: '11px' }}>
                    <th style={{ padding: '8px 10px', textAlign: 'right', width: '115px', borderRight: '1px solid #334155' }}>Debit</th>
                    <th style={{ padding: '8px 10px', textAlign: 'right', width: '115px', borderRight: GROUP_DIVIDER }}>Credit</th>
                    <th style={{ padding: '8px 10px', textAlign: 'right', width: '115px', borderRight: '1px solid #334155' }}>Debit</th>
                    <th style={{ padding: '8px 10px', textAlign: 'right', width: '115px', borderRight: GROUP_DIVIDER }}>Credit</th>
                    <th style={{ padding: '8px 10px', textAlign: 'right', width: '125px', borderRight: '1px solid #334155', fontWeight: 'bold', color: '#fff' }}>Debit</th>
                    <th style={{ padding: '8px 10px', textAlign: 'right', width: '125px', fontWeight: 'bold', color: '#fff' }}>Credit</th>
                  </tr>
                </thead>
                <tbody>
                  {tableRows.map((row) => {
                    const isHeader = row.rowType === 'HEADER';
                    const isSubtotal = row.rowType === 'SUBTOTAL';

                    return (
                      <tr
                        key={row._id}
                        style={{
                          backgroundColor: isSubtotal ? '#e2e8f0' : isHeader ? '#f8fafc' : '#fff',
                          fontWeight: isHeader || isSubtotal ? '1200' : '500',
                          color: isSubtotal ? '#0f172a' : '#1e293b',
                          borderBottom: isSubtotal ? '2px solid #0f172a' : '1px solid #cbd5e1',
                          fontSize: '12px'
                        }}
                      >
                        <td style={{ padding: '8px 10px', fontFamily: 'monospace', borderRight: '1px solid #cbd5e1', color: isSubtotal ? '#0f172a' : '#475569' }}>
                          {row.code}
                        </td>
                        <td style={{ padding: '8px 10px', paddingLeft: `${(row.depth || 0) * 20 + 10}px`, borderRight: GROUP_DIVIDER }}>
                          {row.name}
                        </td>
                        <td style={{ padding: '8px 10px', textAlign: 'right', fontFamily: 'monospace', borderRight: '1px solid #cbd5e1', color: '#475569' }}>
                          {formatMoney(row.openingDebit, isHeader)}
                        </td>
                        <td style={{ padding: '8px 10px', textAlign: 'right', fontFamily: 'monospace', borderRight: GROUP_DIVIDER, color: '#475569' }}>
                          {formatMoney(row.openingCredit, isHeader)}
                        </td>
                        <td style={{ padding: '8px 10px', textAlign: 'right', fontFamily: 'monospace', borderRight: '1px solid #cbd5e1', color: Number(row.periodDebit) > 0 ? '#15803d' : '#64748b' }}>
                          {formatMoney(row.periodDebit, isHeader)}
                        </td>
                        <td style={{ padding: '8px 10px', textAlign: 'right', fontFamily: 'monospace', borderRight: GROUP_DIVIDER, color: Number(row.periodCredit) > 0 ? '#b91c1c' : '#64748b' }}>
                          {formatMoney(row.periodCredit, isHeader)}
                        </td>
                        <td style={{ padding: '8px 10px', textAlign: 'right', fontFamily: 'monospace', borderRight: '1px solid #cbd5e1', color: Number(row.closingDebit) > 0 ? '#15803d' : '#64748b', fontWeight: 'bold', backgroundColor: isHeader ? 'transparent' : '#e2e8f0' }}>
                          {formatMoney(row.closingDebit, isHeader)}
                        </td>
                        <td style={{ padding: '8px 10px', textAlign: 'right', fontFamily: 'monospace', color: Number(row.closingCredit) > 0 ? '#b91c1c' : '#64748b', fontWeight: 'bold', backgroundColor: isHeader ? 'transparent' : '#e2e8f0' }}>
                          {formatMoney(row.closingCredit, isHeader)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr style={{ backgroundColor: '#0f172a', color: '#fff', fontWeight: 'bold', fontSize: '12px' }}>
                    <td colSpan="2" style={{ padding: '12px 10px', textAlign: 'right', borderRight: GROUP_DIVIDER }}>
                      GRAND TOTAL:
                    </td>
                    <td style={{ padding: '12px 10px', textAlign: 'right', fontFamily: 'monospace', borderRight: '1px solid #334155', fontWeight: 'normal' }}>
                      {formatMoney(grandTotals.openingDebit)}
                    </td>
                    <td style={{ padding: '12px 10px', textAlign: 'right', fontFamily: 'monospace', borderRight: GROUP_DIVIDER, fontWeight: 'normal' }}>
                      {formatMoney(grandTotals.openingCredit)}
                    </td>
                    <td style={{ padding: '12px 10px', textAlign: 'right', fontFamily: 'monospace', borderRight: '1px solid #334155', color: '#4ade80', fontWeight: 'normal' }}>
                      {formatMoney(grandTotals.periodDebit)}
                    </td>
                    <td style={{ padding: '12px 10px', textAlign: 'right', fontFamily: 'monospace', borderRight: GROUP_DIVIDER, color: '#f87171', fontWeight: 'normal' }}>
                      {formatMoney(grandTotals.periodCredit)}
                    </td>
                    <td style={{ padding: '12px 10px', textAlign: 'right', fontFamily: 'monospace', borderRight: '1px solid #334155', color: '#4ade80', fontWeight: 'bold', fontSize: '13px', backgroundColor: '#1e293b' }}>
                      {formatMoney(closingDebitTotal)}
                    </td>
                    <td style={{ padding: '12px 10px', textAlign: 'right', fontFamily: 'monospace', color: '#f87171', fontWeight: 'bold', fontSize: '13px', backgroundColor: '#1e293b' }}>
                      {formatMoney(closingCreditTotal)}
                    </td>
                  </tr>

                  <tr style={{ backgroundColor: Math.abs(closingDiff) < 0.01 ? '#f0fdf4' : '#fef2f2', color: Math.abs(closingDiff) < 0.01 ? '#166534' : '#991b1b', fontWeight: 'bold', fontSize: '12px', borderTop: '2px solid #0f172a' }}>
                    <td colSpan="2" style={{ padding: '10px', textAlign: 'right', borderRight: GROUP_DIVIDER }}>
                      CLOSING DIFFERENCE (Debit - Credit):
                    </td>
                    <td colSpan="6" style={{ padding: '10px', textAlign: 'center', fontFamily: 'monospace', fontWeight: 'bold' }}>
                      {Math.abs(closingDiff) < 0.01
                        ? 'Balanced (0.00)'
                        : closingDiff.toLocaleString('en-PK', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>

            <div style={{ marginTop: '20px', textAlign: 'center', fontSize: '12px', color: '#64748b', borderTop: '1px dashed #cbd5e1', paddingTop: '12px' }}>
              Developed with precision by <strong>Muhammad Anis</strong> &copy; {new Date().getFullYear()} All Rights Reserved.
            </div>
          </>
        )}
      </div>
    </div>
  );
}