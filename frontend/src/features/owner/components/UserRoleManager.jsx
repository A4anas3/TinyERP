import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, RefreshCw, ShieldAlert, UserPlus, X } from 'lucide-react';
import { DataTable } from '@/components/erp/DataTable';
import { ErrorState } from '@/components/erp/States';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Field, Input, Select } from '@/components/ui/field';
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/dialog';
import { useToast } from '@/context/ToastContext';
import { AppError } from '@/types/api';
import { ownerApi } from '../api';
import { useDebounce } from '../hooks/useDebounce';

const SCHOOL_ROLES = ['OWNER', 'STAFF', 'INSTRUCTOR', 'LEARNER', 'PARENT'];
const ASSIGNABLE_ROLES = [...SCHOOL_ROLES, 'USER', 'ADMIN'];

function AddUser({ onCreated }) {
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function submit(event) {
    event.preventDefault();
    if (saving) return;
    const data = new FormData(event.currentTarget);
    const password = data.get('password');
    if (new TextEncoder().encode(password).length > 72) {
      setError('Password must fit within 72 UTF-8 bytes.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const user = await ownerApi.createAuthUser({
        fullName: data.get('fullName').trim(),
        email: data.get('email').trim(),
        password,
        role: data.get('role'),
        emailConfirmed: data.has('emailConfirmed'),
      });
      setOpen(false);
      onCreated(user);
    } catch (err) {
      setError(err.message || 'Could not create the login.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <Button size="sm" onClick={() => { setError(''); setOpen(true); }}>
        <UserPlus className="h-4 w-4" /> Add User
      </Button>
      <Dialog open={open} onOpenChange={(next) => { if (!saving) setOpen(next); }}>
        <DialogContent title="Add User" description="Create a verified login with one school role. For an existing learner or instructor, use the email on their school record.">
          <form className="space-y-4" onSubmit={submit}>
            <Field label="Full name" htmlFor="new-name" required>
              <Input id="new-name" name="fullName" required maxLength={150} autoComplete="off" />
            </Field>
            <Field label="Email" htmlFor="new-email" required>
              <Input id="new-email" name="email" type="email" required maxLength={255} autoComplete="off" />
            </Field>
            <Field label="Password" htmlFor="new-password" required hint="At least 8 characters. No email is sent.">
              <Input id="new-password" name="password" type="password" required minLength={8} autoComplete="new-password" />
            </Field>
            <Field label="School role" htmlFor="new-role" required>
              <Select id="new-role" name="role" defaultValue="STAFF">
                {SCHOOL_ROLES.map((role) => <option key={role}>{role}</option>)}
              </Select>
            </Field>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="emailConfirmed" required />
              I have verified this user’s email address.
            </label>
            {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
            <DialogFooter>
              <Button type="button" variant="secondary" disabled={saving} onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={saving}>{saving ? 'Creating…' : 'Create User'}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

function roleBadgeTone(role) {
  switch (role) {
    case 'OWNER':
    case 'ADMIN':
      return 'danger';
    case 'STAFF':
      return 'warning';
    case 'INSTRUCTOR':
      return 'info';
    case 'LEARNER':
    case 'PARENT':
      return 'success';
    default:
      return 'neutral';
  }
}

export function UserRoleManager() {
  const qc = useQueryClient();
  const { pushToast } = useToast();
  const [page, setPage] = useState(0);
  const [size] = useState(20);
  const [search, setSearch] = useState('');
  const [pendingOnly, setPendingOnly] = useState(false);
  const [selectedRoles, setSelectedRoles] = useState({});
  const debSearch = useDebounce(search, 300);

  const usersQuery = useQuery({
    queryKey: ['owner', 'auth-users', { page, size, pendingRole: pendingOnly, q: debSearch }],
    queryFn: ({ signal }) =>
      ownerApi.listAuthUsers(
        {
          page,
          size,
          pendingRole: pendingOnly || undefined,
          q: debSearch.trim() || undefined,
        },
        signal,
      ),
    retry: (failureCount, err) => {
      if (err instanceof AppError && (err.status === 401 || err.status === 403)) {
        return false;
      }
      return failureCount < 1;
    },
    placeholderData: (prev) => prev,
  });

  const verifyMut = useMutation({
    mutationFn: (userId) => ownerApi.verifyAuthUserEmail(userId),
    onSuccess: (updated) => {
      pushToast({
        title: 'Email verified',
        description: `${updated.email} can now sign in.`,
        tone: 'success',
      });
      void qc.invalidateQueries({ queryKey: ['owner', 'auth-users'] });
    },
    onError: (err) => {
      const msg = err instanceof AppError ? err.message : 'Failed to verify email.';
      pushToast({ title: 'Could not verify email', description: msg, tone: 'error' });
    },
  });

  const grantMut = useMutation({
    mutationFn: ({ userId, role }) => ownerApi.grantAuthUserRole(userId, role),
    onSuccess: (updated, vars) => {
      pushToast({
        title: `Assigned ${vars.role}`,
        description: `${updated.email} now has roles: ${updated.roles.join(', ')}`,
        tone: 'success',
      });
      void qc.invalidateQueries({ queryKey: ['owner', 'auth-users'] });
    },
    onError: (err, vars) => {
      const msg = err instanceof AppError ? err.message : `Failed to assign ${vars.role}.`;
      pushToast({ title: 'Could not assign role', description: msg, tone: 'error' });
    },
  });

  const revokeMut = useMutation({
    mutationFn: ({ userId, role }) => ownerApi.revokeAuthUserRole(userId, role),
    onSuccess: (updated, vars) => {
      pushToast({
        title: `Removed ${vars.role}`,
        description: `${updated.email} now has roles: ${updated.roles.join(', ') || 'none'}`,
        tone: 'success',
      });
      void qc.invalidateQueries({ queryKey: ['owner', 'auth-users'] });
    },
    onError: (err, vars) => {
      const msg = err instanceof AppError ? err.message : `Failed to remove ${vars.role}.`;
      pushToast({ title: 'Could not remove role', description: msg, tone: 'error' });
    },
  });

  const isAuthAdminDenied =
    usersQuery.isError &&
    usersQuery.error instanceof AppError &&
    (usersQuery.error.status === 401 || usersQuery.error.status === 403);

  const columns = [
    {
      key: 'user',
      header: 'User',
      render: (u) => (
        <div className="min-w-0">
          <p className="truncate font-semibold text-black">{u.fullName || 'Unnamed user'}</p>
          <p className="truncate text-xs text-slate-600">{u.email}</p>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (u) => {
        const hasSchoolRole = (u.roles ?? []).some((role) => SCHOOL_ROLES.includes(role));
        return (
          <div className="flex flex-wrap items-center gap-1">
            {u.enabled ? <Badge tone="success">Active</Badge> : <Badge tone="danger">Disabled</Badge>}
            {!hasSchoolRole && <Badge tone="warning">Needs role</Badge>}
            {!u.emailVerified && (
              <>
                <Badge tone="warning">Unverified</Badge>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  className="h-6 px-2 text-[11px]"
                  disabled={verifyMut.isPending}
                  onClick={() => verifyMut.mutate(u.id)}
                >
                  <CheckCircle2 className="h-3 w-3" />
                  Verify email
                </Button>
              </>
            )}
          </div>
        );
      },
    },
    {
      key: 'roles',
      header: 'Assigned Roles',
      render: (u) => (
        <div className="flex flex-wrap gap-1">
          {(u.roles ?? []).length === 0 ? (
            <span className="text-xs text-slate-500">None</span>
          ) : (
            u.roles.map((role) => (
              <span key={role} className="inline-flex items-center gap-1">
                <Badge tone={roleBadgeTone(role)}>{role}</Badge>
                <button
                  type="button"
                  aria-label={`Remove ${role} from ${u.email}`}
                  disabled={revokeMut.isPending}
                  onClick={() => revokeMut.mutate({ userId: u.id, role })}
                  className="inline-flex h-4 w-4 items-center justify-center rounded-full text-slate-500 hover:bg-slate-200 hover:text-black disabled:opacity-50"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))
          )}
        </div>
      ),
    },
    {
      key: 'assign',
      header: 'Assign Role',
      render: (u) => {
        const chosen = selectedRoles[u.id] ?? 'STAFF';
        const alreadyHas = (u.roles ?? []).includes(chosen);
        return (
          <div className="flex flex-wrap items-center gap-2">
            <Select
              aria-label={`Role to assign for ${u.email}`}
              value={chosen}
              onChange={(e) => setSelectedRoles((prev) => ({ ...prev, [u.id]: e.target.value }))}
              className="h-8 w-36 text-xs"
            >
              {ASSIGNABLE_ROLES.map((role) => (
                <option key={role} value={role}>
                  {role}
                </option>
              ))}
            </Select>
            <Button
              type="button"
              size="sm"
              variant="primary"
              disabled={grantMut.isPending || alreadyHas}
              onClick={() => grantMut.mutate({ userId: u.id, role: chosen })}
            >
              <UserPlus className="h-3.5 w-3.5" />
              Assign Role
            </Button>
          </div>
        );
      },
    },
  ];

  const pageInfo = usersQuery.data
    ? {
        items: usersQuery.data.items ?? [],
        page: usersQuery.data.page ?? 0,
        size: usersQuery.data.size ?? size,
        totalItems: usersQuery.data.totalElements ?? usersQuery.data.totalItems ?? 0,
        totalPages: usersQuery.data.totalPages ?? 0,
      }
    : undefined;

  return (
    <section className="space-y-3 rounded-lg border border-slate-200 bg-white p-4 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-bold text-black">Users and roles</h2>
          <p className="text-xs text-slate-600">
            Grant or revoke school roles (<code>OWNER</code>, <code>STAFF</code>, <code>INSTRUCTOR</code>,{' '}
            <code>LEARNER</code>, <code>PARENT</code>) and auth roles (<code>USER</code>, <code>ADMIN</code>).
            Users waiting on a role can click <strong>Recheck access</strong> right after assignment.
          </p>
        </div>
        <div className="flex items-center gap-2">
        {usersQuery.isSuccess && (
          <AddUser onCreated={(user) => {
            pushToast({ title: 'User created', description: user.email, tone: 'success' });
            setPendingOnly(false);
            setSearch('');
            setPage(Math.floor(pageInfo.totalItems / size));
            void qc.invalidateQueries({ queryKey: ['owner', 'auth-users'] });
          }} />
        )}
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={() => void usersQuery.refetch()}
          disabled={usersQuery.isFetching}
        >
          <RefreshCw className={usersQuery.isFetching ? 'h-3.5 w-3.5 animate-spin' : 'h-3.5 w-3.5'} />
          Refresh
        </Button>
        </div>
      </div>

      {!isAuthAdminDenied && (
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-md border border-slate-200 bg-slate-50 p-0.5">
            <button
              type="button"
              onClick={() => {
                setPendingOnly(false);
                setPage(0);
              }}
              className={`rounded px-2.5 py-1 text-xs font-medium cursor-pointer ${
                !pendingOnly ? 'bg-white text-black shadow-xs' : 'text-slate-600 hover:text-black'
              }`}
            >
              All users
            </button>
            <button
              type="button"
              onClick={() => {
                setPendingOnly(true);
                setPage(0);
              }}
              className={`rounded px-2.5 py-1 text-xs font-medium cursor-pointer ${
                pendingOnly ? 'bg-amber-100 text-amber-950 shadow-xs' : 'text-slate-600 hover:text-black'
              }`}
            >
              Pending school role
            </button>
          </div>
          <Input
            aria-label="Search users by name or email"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(0);
            }}
            placeholder="Search by name or email…"
            className="h-8 max-w-xs text-xs"
          />
        </div>
      )}

      {isAuthAdminDenied ? (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950"
        >
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
          <div>
            <p className="font-semibold">auth-service ADMIN role required</p>
            <p className="mt-0.5">
              Your current login does not hold an <code>ADMIN</code>, <code>OWNER</code>, or <code>STAFF</code>{' '}
              role in <code>auth-service</code>, so user role assignment cannot be loaded. Sign in with an
              authorized account or assign roles via <code>POST /admin/users/{'{id}'}/roles</code>.
            </p>
          </div>
        </div>
      ) : usersQuery.isError ? (
        <ErrorState error={usersQuery.error} onRetry={() => void usersQuery.refetch()} />
      ) : (
        <DataTable
          columns={columns}
          data={pageInfo?.items ?? []}
          rowKey={(u) => u.id}
          loading={usersQuery.isLoading}
          pageInfo={pageInfo}
          onPageChange={setPage}
        />
      )}
    </section>
  );
}
