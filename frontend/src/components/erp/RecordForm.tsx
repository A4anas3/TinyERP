import { useEffect, useState, type ReactNode } from 'react';
import { Edit3, Printer, RotateCcw, Save, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Tabs, type TabItem } from '@/components/ui/tabs';
import { StatusPipeline, type PipelineStage } from './StatusPipeline';

export interface SmartStat {
  label: string;
  count: number | string;
  onClick?: () => void;
}

export interface RecordFormProps {
  title: string;
  subtitle?: string;
  stages?: PipelineStage[];
  currentStage?: string;
  onSelectStage?: (stageKey: string) => void;
  smartStats?: SmartStat[];
  canEdit?: boolean;
  isEditing?: boolean;
  defaultEditing?: boolean;
  onEditingChange?: (editing: boolean) => void;
  isDirty?: boolean;
  saving?: boolean;
  onSave?: () => void | Promise<void>;
  onDiscard?: () => void;
  /** Show Delete ONLY when a matching backend DELETE operation exists */
  onDelete?: () => void | Promise<void>;
  deleteLabel?: string;
  deleteConsequences?: ReactNode;
  onPrint?: () => void;
  headerActions?: ReactNode;
  tabs?: TabItem[];
  activeTab?: string;
  onTabChange?: (tabId: string) => void;
  summary?: ReactNode;
  chatter?: ReactNode;
  children: ReactNode;
}

/**
 * Odoo-style RecordForm:
 * - Starts in read mode with status pipeline, smart stat buttons, tabs, and activity chatter.
 * - Edit opens a draft. Save validates & submits once. Discard restores server values.
 * - Warns before browser unload if unsaved changes exist.
 * - Shows Delete only when onDelete is explicitly provided.
 */
export function RecordForm({
  title,
  subtitle,
  stages,
  currentStage,
  onSelectStage,
  smartStats = [],
  canEdit = false,
  isEditing: controlledEditing,
  defaultEditing = false,
  onEditingChange,
  isDirty = false,
  saving = false,
  onSave,
  onDiscard,
  onDelete,
  deleteLabel = 'Delete',
  deleteConsequences,
  onPrint,
  headerActions,
  tabs,
  activeTab,
  onTabChange,
  summary,
  chatter,
  children,
}: RecordFormProps) {
  const [internalEditing, setInternalEditing] = useState(defaultEditing);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const editing = controlledEditing ?? internalEditing;

  const setEditing = (next: boolean) => {
    setInternalEditing(next);
    onEditingChange?.(next);
  };

  useEffect(() => {
    if (!editing || !isDirty) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [editing, isDirty]);

  const handleConfirmDelete = async () => {
    if (!onDelete) return;
    setDeleting(true);
    try {
      await onDelete();
      setDeleteDialogOpen(false);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="flex flex-col gap-3">
      {/* Control bar */}
      <div className="no-print flex flex-col gap-2.5 rounded-lg border border-slate-200 bg-white p-3 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h1 className="truncate text-base font-bold text-black sm:text-xl">{title}</h1>
          {subtitle && <p className="text-xs text-slate-700">{subtitle}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {headerActions}
          {onPrint && (
            <Button type="button" variant="secondary" size="sm" onClick={onPrint}>
              <Printer className="h-3.5 w-3.5" aria-hidden="true" />
              Print
            </Button>
          )}
          {!editing && canEdit && (
            <Button type="button" variant="primary" size="sm" onClick={() => setEditing(true)}>
              <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
              Edit
            </Button>
          )}
          {editing && (
            <>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={saving}
                onClick={() => {
                  onDiscard?.();
                  setEditing(false);
                }}
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Discard
              </Button>
              <Button
                type="button"
                variant="success"
                size="sm"
                loading={saving}
                onClick={() => void onSave?.()}
              >
                <Save className="h-3.5 w-3.5" aria-hidden="true" />
                Save
              </Button>
            </>
          )}
          {onDelete && !editing && (
            <Button
              type="button"
              variant="danger"
              size="sm"
              onClick={() => setDeleteDialogOpen(true)}
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              {deleteLabel}
            </Button>
          )}
        </div>
      </div>

      {/* Status pipeline */}
      {stages && currentStage && (
        <StatusPipeline
          stages={stages}
          currentStage={currentStage}
          onSelectStage={onSelectStage}
        />
      )}

      {/* Main sheet + optional chatter column */}
      <div className={chatter ? 'grid grid-cols-1 gap-3 xl:grid-cols-3' : 'flex flex-col gap-3'}>
        <div className={chatter ? 'flex flex-col gap-3 xl:col-span-2' : 'flex flex-col gap-3'}>
          <div className="rounded-lg border border-slate-200 bg-white shadow-xs">
            {/* Related record stat buttons */}
            {smartStats.length > 0 && (
              <div className="no-print flex flex-wrap justify-end gap-1.5 border-b border-slate-200 bg-slate-50/70 px-3 py-2">
                {smartStats.map((stat) => (
                  <button
                    key={stat.label}
                    type="button"
                    onClick={stat.onClick}
                    disabled={!stat.onClick}
                    className="inline-flex min-h-11 sm:min-h-9 flex-col items-start justify-center rounded-md border border-slate-300 bg-white px-3 py-1 text-left transition-colors hover:border-indigo-400 hover:bg-indigo-50/40 disabled:cursor-default disabled:hover:border-slate-300 disabled:hover:bg-white cursor-pointer"
                  >
                    <span className="text-xs font-bold text-black tabular-nums">{stat.count}</span>
                    <span className="text-[11px] text-slate-700">{stat.label}</span>
                  </button>
                ))}
              </div>
            )}

            {summary && <div className="border-b border-slate-200 p-4">{summary}</div>}

            {tabs && activeTab && onTabChange && (
              <Tabs items={tabs} activeId={activeTab} onChange={onTabChange} />
            )}

            <div className="p-4">{children}</div>
          </div>
        </div>

        {chatter && <aside className="no-print xl:col-span-1">{chatter}</aside>}
      </div>

      {/* Delete confirmation dialog */}
      {onDelete && (
        <ConfirmDialog
          open={deleteDialogOpen}
          onOpenChange={setDeleteDialogOpen}
          title={`${deleteLabel} this record?`}
          description="This action cannot be undone. Please confirm before continuing."
          consequences={deleteConsequences}
          confirmLabel={deleteLabel}
          dismissLabel="Cancel"
          tone="danger"
          loading={deleting}
          onConfirm={handleConfirmDelete}
        />
      )}
    </div>
  );
}
