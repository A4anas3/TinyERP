import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, RefreshCw, RotateCcw, Save, ShieldCheck } from 'lucide-react';
import { FilterBar } from '@/components/erp/FilterBar';
import { ModuleHeader } from '@/components/erp/ModuleHeader';
import { ErrorState, LoadingSkeleton } from '@/components/erp/States';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { useToast } from '@/context/ToastContext';
import { queryKeys } from '@/lib/queryKeys';
import { AppError } from '@/types/api';
import { ownerApi } from '../api';
import { OwnerGuard } from '../components/OwnerGuard';
import { OwnerSubNav } from '../components/OwnerSubNav';
import {
  getSettingMeta,
  SETTING_GROUPS,
  validateSettingValue,
} from '../config/settingsConfig';
import { useDebounce } from '../hooks/useDebounce';

function SettingsContent() {
  const qc = useQueryClient();
  const { pushToast } = useToast();
  const [search, setSearch] = useState('');
  const [drafts, setDrafts] = useState({});
  const [serverErrors, setServerErrors] = useState({});
  const [savingKey, setSavingKey] = useState(null);

  const debSearch = useDebounce(search, 300);

  const settingsQuery = useQuery({
    queryKey: queryKeys.owner.settings(),
    queryFn: ({ signal }) => ownerApi.listSettings(signal),
    placeholderData: (prev) => prev,
  });

  // Initialize/sync server values only for untouched keys
  const serverMap = useMemo(() => {
    const map = {};
    for (const s of settingsQuery.data ?? []) {
      map[s.settingKey] = s;
    }
    return map;
  }, [settingsQuery.data]);

  const modifiedKeys = useMemo(
    () =>
      Object.entries(drafts)
        .filter(([key, val]) => serverMap[key] && val !== serverMap[key].settingValue)
        .map(([key]) => key),
    [drafts, serverMap],
  );

  // Warn user on browser close/refresh when unsaved settings exist
  useEffect(() => {
    if (modifiedKeys.length === 0) return;
    const handler = (e) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [modifiedKeys.length]);

  const saveMut = useMutation({
    mutationFn: ({ key, value, version }) =>
      ownerApi.updateSetting(key, { settingValue: value, version }),
    onSuccess: (updated) => {
      setDrafts((prev) => {
        const next = { ...prev };
        delete next[updated.settingKey];
        return next;
      });
      setServerErrors((prev) => {
        const next = { ...prev };
        delete next[updated.settingKey];
        return next;
      });
      pushToast({ title: `Saved ${updated.settingKey}`, tone: 'success' });
      void qc.invalidateQueries({ queryKey: queryKeys.owner.settings() });
    },
    onError: (err, vars) => {
      const msg = err instanceof AppError ? err.message : 'Failed to save setting.';
      setServerErrors((prev) => ({ ...prev, [vars.key]: msg }));
      pushToast({ title: `Could not save ${vars.key}`, description: msg, tone: 'error' });
    },
    onSettled: () => setSavingKey(null),
  });

  const handleSaveOne = (setting) => {
    const val = drafts[setting.settingKey] ?? setting.settingValue;
    const clientError = validateSettingValue(setting.settingKey, val);
    if (clientError) {
      setServerErrors((prev) => ({ ...prev, [setting.settingKey]: clientError }));
      return;
    }
    setSavingKey(setting.settingKey);
    saveMut.mutate({ key: setting.settingKey, value: val, version: setting.version });
  };

  const handleDiscardOne = (key) => {
    setDrafts((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
    setServerErrors((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const grouped = useMemo(() => {
    const q = debSearch.trim().toLowerCase();
    const bucket = {
      school: [],
      hours: [],
      booking: [],
      fees: [],
      licence: [],
      mock: [],
      alerts: [],
      other: [],
    };
    for (const setting of settingsQuery.data ?? []) {
      const meta = getSettingMeta(setting.settingKey);
      if (
        q &&
        !setting.settingKey.toLowerCase().includes(q) &&
        !meta.label.toLowerCase().includes(q) &&
        !(setting.description ?? '').toLowerCase().includes(q)
      ) {
        continue;
      }
      bucket[meta.group].push(setting);
    }
    return bucket;
  }, [settingsQuery.data, debSearch]);

  const missingGstin =
    serverMap['school_gstin'] && !serverMap['school_gstin'].settingValue.trim();

  return (
    <div className="space-y-3">
      <OwnerSubNav />

      <ModuleHeader
        title="School Settings"
        subtitle="Changes are validated by key and saved with optimistic locking (version). Deployment secrets are never exposed here."
        count={settingsQuery.data?.length}
        countLabel="keys"
        actions={
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => void settingsQuery.refetch()}
            disabled={settingsQuery.isFetching}
          >
            <RefreshCw className={settingsQuery.isFetching ? 'h-3.5 w-3.5 animate-spin' : 'h-3.5 w-3.5'} />
            Refresh
          </Button>
        }
      />

      {missingGstin && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <div>
            <p className="font-semibold">GSTIN is blank</p>
            <p>Fill <code>school_name</code>, <code>school_address</code>, and <code>school_gstin</code> so issued bills are compliant GST invoices.</p>
          </div>
        </div>
      )}

      {modifiedKeys.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs text-indigo-950">
          <span>
            <strong>{modifiedKeys.length}</strong> unsaved setting{modifiedKeys.length === 1 ? '' : 's'}. Save each modified key below.
          </span>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => {
              setDrafts({});
              setServerErrors({});
            }}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Discard All
          </Button>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-xs shadow-xs">
        <div className="flex items-center gap-2 text-slate-700">
          <ShieldCheck className="h-4 w-4 text-indigo-600" />
          <span>Assign school and auth roles to user accounts (requires <code>ADMIN</code> role in auth-service).</span>
        </div>
        <Button asChild size="sm" variant="secondary">
          <Link to="/owner/users">Manage User Roles</Link>
        </Button>
      </div>

      <FilterBar
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search setting key, label, or description…"
      />

      {settingsQuery.isLoading ? (
        <LoadingSkeleton rows={8} />
      ) : settingsQuery.isError ? (
        <ErrorState error={settingsQuery.error} onRetry={() => void settingsQuery.refetch()} />
      ) : (
        <div className="space-y-4">
          {SETTING_GROUPS.map((group) => {
            const items = grouped[group.key];
            if (items.length === 0) return null;
            return (
              <section
                key={group.key}
                className="rounded-lg border border-slate-200 bg-white shadow-xs"
              >
                <div className="border-b border-slate-200 bg-slate-50 px-4 py-2.5">
                  <h2 className="text-sm font-bold text-black">{group.label}</h2>
                  <p className="text-xs text-slate-600">{group.description}</p>
                </div>

                <div className="divide-y divide-slate-100">
                  {items.map((setting) => {
                    const meta = getSettingMeta(setting.settingKey);
                    const value = drafts[setting.settingKey] ?? setting.settingValue;
                    const dirty = value !== setting.settingValue;
                    const inlineErr = serverErrors[setting.settingKey];

                    return (
                      <div
                        key={setting.settingKey}
                        className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-start sm:justify-between"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-semibold text-black sm:text-sm">
                              {meta.label}
                            </span>
                            <code className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-700">
                              {setting.settingKey}
                            </code>
                            {dirty && <Badge tone="warning">Unsaved</Badge>}
                          </div>
                          {setting.description && (
                            <p className="mt-0.5 text-xs text-slate-600">{setting.description}</p>
                          )}
                        </div>

                        <div className="flex w-full flex-col gap-2 sm:w-80 sm:shrink-0">
                          <Field error={inlineErr}>
                            {meta.kind === 'textarea' ? (
                              <Textarea
                                value={value}
                                hasError={Boolean(inlineErr)}
                                rows={2}
                                placeholder={meta.placeholder}
                                onChange={(e) => {
                                  setDrafts((p) => ({ ...p, [setting.settingKey]: e.target.value }));
                                  setServerErrors((p) => {
                                    const next = { ...p };
                                    delete next[setting.settingKey];
                                    return next;
                                  });
                                }}
                              />
                            ) : meta.kind === 'boolean' ? (
                              <Select
                                value={value.toLowerCase()}
                                hasError={Boolean(inlineErr)}
                                onChange={(e) =>
                                  setDrafts((p) => ({ ...p, [setting.settingKey]: e.target.value }))
                                }
                              >
                                <option value="true">Enabled (true)</option>
                                <option value="false">Disabled (false)</option>
                              </Select>
                            ) : meta.kind === 'select' && meta.options ? (
                              <Select
                                value={value.toUpperCase()}
                                hasError={Boolean(inlineErr)}
                                onChange={(e) =>
                                  setDrafts((p) => ({ ...p, [setting.settingKey]: e.target.value }))
                                }
                              >
                                {meta.options.map((opt) => (
                                  <option key={opt} value={opt}>
                                    {opt}
                                  </option>
                                ))}
                              </Select>
                            ) : (
                              <Input
                                type={
                                  meta.kind === 'time'
                                    ? 'time'
                                    : meta.kind === 'integer' || meta.kind === 'decimal'
                                      ? 'number'
                                      : 'text'
                                }
                                step={meta.kind === 'decimal' ? meta.step ?? '0.01' : meta.kind === 'integer' ? '1' : undefined}
                                min={meta.min}
                                max={meta.max}
                                value={value}
                                hasError={Boolean(inlineErr)}
                                placeholder={meta.placeholder}
                                onChange={(e) => {
                                  setDrafts((p) => ({ ...p, [setting.settingKey]: e.target.value }));
                                  setServerErrors((p) => {
                                    const next = { ...p };
                                    delete next[setting.settingKey];
                                    return next;
                                  });
                                }}
                              />
                            )}
                          </Field>

                          {dirty && (
                            <div className="flex justify-end gap-1.5">
                              <Button
                                type="button"
                                variant="secondary"
                                size="sm"
                                disabled={savingKey === setting.settingKey}
                                onClick={() => handleDiscardOne(setting.settingKey)}
                              >
                                Discard
                              </Button>
                              <Button
                                type="button"
                                variant="success"
                                size="sm"
                                loading={savingKey === setting.settingKey}
                                onClick={() => handleSaveOne(setting)}
                              >
                                <Save className="h-3.5 w-3.5" />
                                Save
                              </Button>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function SettingsPage() {
  return (
    <OwnerGuard>
      <SettingsContent />
    </OwnerGuard>
  );
}
