import {
  AlertCircle,
  Ban,
  CheckCircle2,
  Clock,
  FileEdit,
  RotateCcw,
  Wallet,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { isOverdue } from '@/lib/datetime';
import type { ExpenseCategory, InvoiceStatus, PaymentEntryType, PayrollStatus } from '../types';

export function PayrollStatusBadge({ status }: { status: PayrollStatus }) {
  switch (status) {
    case 'DRAFT':
      return (
        <Badge tone="neutral" icon={<FileEdit className="h-3 w-3" />}>
          Draft
        </Badge>
      );
    case 'APPROVED':
      return (
        <Badge tone="warning" icon={<Clock className="h-3 w-3" />}>
          Approved
        </Badge>
      );
    case 'PAID':
      return (
        <Badge tone="success" icon={<CheckCircle2 className="h-3 w-3" />}>
          Paid
        </Badge>
      );
  }
}

export function InvoiceStatusBadge({ status }: { status: InvoiceStatus | string }) {
  switch (status) {
    case 'PAID':
      return (
        <Badge tone="success" icon={<CheckCircle2 className="h-3 w-3" />}>
          Paid
        </Badge>
      );
    case 'PART_PAID':
      return (
        <Badge tone="warning" icon={<Clock className="h-3 w-3" />}>
          Part Paid
        </Badge>
      );
    case 'ISSUED':
      return (
        <Badge tone="info" icon={<AlertCircle className="h-3 w-3" />}>
          Issued
        </Badge>
      );
    case 'CANCELLED':
      return (
        <Badge tone="danger" icon={<Ban className="h-3 w-3" />}>
          Cancelled
        </Badge>
      );
    default:
      return <Badge tone="neutral">{status}</Badge>;
  }
}

export function PaymentTypeBadge({ entryType }: { entryType: PaymentEntryType | string }) {
  if (entryType === 'REFUND') {
    return (
      <Badge tone="danger" icon={<RotateCcw className="h-3 w-3" />}>
        Refund
      </Badge>
    );
  }
  return (
    <Badge tone="success" icon={<Wallet className="h-3 w-3" />}>
      Receipt
    </Badge>
  );
}

export function ShareStatusBadge({
  revokedAt,
  expiresAt,
}: {
  revokedAt: string | null;
  expiresAt: string;
}) {
  if (revokedAt) {
    return (
      <Badge tone="danger" icon={<Ban className="h-3 w-3" />}>
        Revoked
      </Badge>
    );
  }
  if (isOverdue(expiresAt)) {
    return (
      <Badge tone="warning" icon={<Clock className="h-3 w-3" />}>
        Expired
      </Badge>
    );
  }
  return (
    <Badge tone="success" icon={<CheckCircle2 className="h-3 w-3" />}>
      Active
    </Badge>
  );
}

export function ExpenseCategoryBadge({ category }: { category: ExpenseCategory }) {
  const tone =
    category === 'SALARY'
      ? 'primary'
      : category === 'FINE'
        ? 'danger'
        : category === 'FUEL'
          ? 'warning'
          : category === 'SERVICE'
            ? 'info'
            : 'neutral';
  return <Badge tone={tone}>{category.replaceAll('_', ' ')}</Badge>;
}
