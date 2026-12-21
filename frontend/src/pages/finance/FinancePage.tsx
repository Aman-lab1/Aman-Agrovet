import { useState } from 'react';
import { ModuleShell } from '../../components/common/ModuleShell';
import { OwnerOnlyNotice } from '../../components/common/OwnerOnlyNotice';
import { useAuth } from '../../contexts/AuthContext';

export function FinancePage() {
  const { isOwner } = useAuth();
  const [activeTab, setActiveTab] = useState<'salaries' | 'payments'>('salaries');

  if (!isOwner) {
    return <OwnerOnlyNotice moduleName="Finance" />;
  }

  const columnsByTab: Record<'salaries' | 'payments', string[]> = {
    salaries: [
      'Salary Month',
      'Employee',
      'Attendance (P / HD / A / L)',
      'Base Salary (₹)',
      'Adjustments (₹)',
      'Net Payable (₹)',
      'Status',
    ],
    payments: [
      'Payment Date',
      'Employee / Salary Month',
      'Amount (INR ₹)',
      'Method',
      'Reference No',
      'Reversal Status',
    ],
  };

  const actionByTab: Record<'salaries' | 'payments', string> = {
    salaries: 'Generate Salary Run',
    payments: 'Record Salary Payment',
  };

  return (
    <ModuleShell
      title="Finance — Salaries & Payments (Owner-Only)"
      subtitle="Monthly employee salaries and salary settlements in INR (₹); general farm expenses are managed in Folio"
      connectedPhase="Phase 6"
      primaryActionLabel={actionByTab[activeTab]}
      tabs={[
        { id: 'salaries', label: 'Monthly Salaries' },
        { id: 'payments', label: 'Salary Payments' },
      ]}
      activeTabId={activeTab}
      onTabChange={(id) => setActiveTab(id as 'salaries' | 'payments')}
      filters={['Salary Month', 'Employee', 'Status (Active / Voided / Reversed)']}
      columns={columnsByTab[activeTab]}
      summaryStrip={
        <div className="grid grid-cols-1 gap-3 rounded-lg border border-border bg-surface p-4 sm:grid-cols-3">
          <div>
            <p className="text-xs text-muted">Salaries Payable</p>
            <p className="mt-1 font-mono text-sm font-semibold text-foreground">₹0.00</p>
          </div>
          <div>
            <p className="text-xs text-muted">Salaries Paid Out</p>
            <p className="mt-1 font-mono text-sm font-semibold text-status-nominal">₹0.00</p>
          </div>
          <div>
            <p className="text-xs text-muted">Outstanding Salary Balance</p>
            <p className="mt-1 font-mono text-sm font-semibold text-status-warning">₹0.00</p>
          </div>
        </div>
      }
      emptyStateTitle="Salaries & Salary Payments Shell"
      emptyStateDescription="Attendance-assisted monthly salary runs, partial/full salary payments with overpayment protection, and payment reversals will be connected in Phase 6. General cashbook expenses are excluded (handled in Folio)."
    />
  );
}
