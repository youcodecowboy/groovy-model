'use client';

import { useState } from 'react';
import type { ActionPlan, VerificationReport } from '@/lib/pipeline';

export type ApprovalDecision = 'approve' | 'reject' | 'edit';

export interface ApprovalOptions {
  rejectionReason?: string;
  userComments?: string;
  edits?: { removeOperations?: string[]; modifyOperations?: Array<{ operationId: string; changes: Record<string, unknown> }>; acceptRisks?: string[] };
}

export interface ApprovalPanelProps {
  actionPlan: ActionPlan;
  verificationReport?: VerificationReport;
  onApprove: (decision: ApprovalDecision, options?: ApprovalOptions) => void;
  isSubmitting?: boolean;
}

export function ApprovalPanel({ actionPlan, verificationReport, onApprove, isSubmitting }: ApprovalPanelProps) {
  const [showDetails, setShowDetails] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [showRejectDialog, setShowRejectDialog] = useState(false);

  const handleApprove = () => onApprove('approve');
  const handleReject = () => {
    onApprove('reject', { rejectionReason: rejectReason || 'User rejected' });
    setShowRejectDialog(false);
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'valid':
        return 'bg-green-100 dark:bg-green-900/30 text-green-600';
      case 'invalid':
        return 'bg-red-100 dark:bg-red-900/30 text-red-600';
      default:
        return 'bg-yellow-100 dark:bg-yellow-900/30 text-yellow-600';
    }
  };

  return (
    <div className="bg-purple-50 dark:bg-purple-900/20 border border-purple-200 dark:border-purple-800 rounded-lg overflow-hidden">
      <div className="p-4 border-b border-purple-200 dark:border-purple-700">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-purple-900 dark:text-purple-100">Plan Awaiting Approval</h2>
          {verificationReport && (
            <span className={`text-xs px-2 py-1 rounded ${getStatusColor(verificationReport.status)}`}>
              {verificationReport.status}
            </span>
          )}
        </div>
      </div>

      <div className="p-4 space-y-4">
        {/* Action Plan Summary */}
        <div>
          <p className="text-sm text-zinc-900 dark:text-zinc-100">
            {actionPlan.estimated_impact}
          </p>
          {actionPlan.rollback_possible && (
            <span className="inline-block mt-1 px-2 py-0.5 text-[10px] bg-green-100 dark:bg-green-900/30 text-green-600 rounded">
              Rollback possible
            </span>
          )}
        </div>

        {/* Steps */}
        <button onClick={() => setShowDetails(!showDetails)} className="text-xs text-zinc-500 hover:text-zinc-700">
          {showDetails ? '▼' : '▶'} {actionPlan.steps.length} action step{actionPlan.steps.length !== 1 ? 's' : ''}
        </button>

        {showDetails && (
          <div className="space-y-2">
            {actionPlan.steps.map((step) => (
              <div key={step.id} className="p-2 bg-zinc-100 dark:bg-zinc-800 rounded text-xs">
                <div className="font-mono text-zinc-900 dark:text-zinc-100">{step.action}</div>
                <div className="text-zinc-600 dark:text-zinc-400 mt-1">Target: {step.target}</div>
                {Object.keys(step.parameters).length > 0 && (
                  <pre className="mt-1 text-zinc-500 overflow-auto text-[10px]">
                    {JSON.stringify(step.parameters, null, 2)}
                  </pre>
                )}
              </div>
            ))}
          </div>
        )}

        {/* Verification Report Checks */}
        {verificationReport && verificationReport.checks.length > 0 && (
          <div className="p-3 bg-zinc-100 dark:bg-zinc-800/50 rounded border border-zinc-200 dark:border-zinc-700">
            <h3 className="text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-2">Verification Checks</h3>
            <ul className="text-xs space-y-1">
              {verificationReport.checks.map((check, i) => (
                <li key={i} className={`flex items-start gap-2 ${check.passed ? 'text-green-700 dark:text-green-300' : 'text-red-700 dark:text-red-300'}`}>
                  <span>{check.passed ? '✓' : '✗'}</span>
                  <span><span className="font-medium">{check.name}:</span> {check.message}</span>
                </li>
              ))}
            </ul>
            {verificationReport.summary && (
              <p className="mt-2 text-xs text-zinc-600 dark:text-zinc-400">{verificationReport.summary}</p>
            )}
          </div>
        )}
      </div>

      <div className="p-4 border-t border-purple-200 dark:border-purple-700 flex justify-end gap-3">
        <button onClick={() => setShowRejectDialog(true)} disabled={isSubmitting} className="px-4 py-2 text-sm text-red-600 hover:text-red-700">
          Reject
        </button>
        <button onClick={handleApprove} disabled={isSubmitting} className="px-4 py-2 bg-green-600 text-white text-sm font-medium rounded-md hover:bg-green-700 disabled:opacity-50">
          {isSubmitting ? 'Processing...' : 'Approve'}
        </button>
      </div>

      {showRejectDialog && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white dark:bg-zinc-900 rounded-lg p-6 max-w-md w-full mx-4">
            <h3 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100 mb-4">Reject Plan</h3>
            <textarea
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Reason for rejection..."
              className="w-full px-3 py-2 text-sm border border-zinc-300 dark:border-zinc-600 rounded-md bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 h-24"
            />
            <div className="flex justify-end gap-3 mt-4">
              <button onClick={() => setShowRejectDialog(false)} className="px-4 py-2 text-sm text-zinc-600 hover:text-zinc-700">
                Cancel
              </button>
              <button onClick={handleReject} className="px-4 py-2 bg-red-600 text-white text-sm font-medium rounded-md hover:bg-red-700">
                Reject
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
