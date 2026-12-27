import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Clock3, Ellipsis, RefreshCw, Trash2, UserPlus, UserRoundCheck, UserRoundMinus, X } from 'lucide-react';
import { DataTable } from '@/components/erp/DataTable';
import { SearchBar } from '@/components/erp/SearchBar';
import { ErrorState } from '@/components/erp/States';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Field, Input, Select } from '@/components/ui/field';
import { ConfirmDialog, Dialog, DialogContent, DialogFooter } from '@/components/ui/dialog';
import { useToast } from '@/context/ToastContext';
import { useAuth } from '@/context/AuthContext';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { ownerApi } from '../api';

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
      <Button size="sm" className="max-sm:order-4 max-sm:px-2 sm:min-h-9 max-[360px]:[&_svg]:hidden" onClick={() => { setError(''); setOpen(true); }}>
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
      return 'primary';
    case 'STAFF':
      return 'neutral';
    case 'INSTRUCTOR':
      return 'info';
    case 'LEARNER':
    case 'PARENT':
      return 'success';
    default:
      return 'neutral';
  }
}

function UserIdentity({ user, self }) {
  const name = user.fullName || user.email;
  const initials = name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join('');
  return (
    <div className="flex min-w-0 items-center gap-2.5 py-1">
      <span aria-hidden="true" className="flex size-9 shrink-0 @min-[44rem]/list:@max-[58rem]/list:hidden items-center justify-center rounded-full bg-brand-100 text-xs font-semibold text-brand-800 uppercase">
        {initials}
      </span>
      <div className="min-w-0 [overflow-wrap:anywhere]">
        <p className="font-semibold">{user.fullName || 'Unnamed user'}{self && <span className="text-xs font-normal text-muted-foreground"> (you)</span>}</p>
        <p className="text-xs text-muted-foreground">{user.email}</p>
      </div>
    </div>
  );
}

function AssignRole({ user, onAssign, disabled }) {
  const [selection, setSelection] = useState('');
  const available = ASSIGNABLE_ROLES.filter((role) => !user.roles.includes(role));
  if (!available.length) return <span className="text-xs text-muted-foreground">All roles assigned</span>;
  const chosen = available.includes(selection) ? selection : '';
  return (
    <div className="flex min-w-0 flex-1 items-center gap-1.5">
      <Select
        aria-label={`Role to assign for ${user.email}`}
        value={chosen}
        onChange={(event) => setSelection(event.target.value)}
        disabled={disabled}
        className="min-w-0 flex-1 px-2 sm:min-h-8 sm:text-xs"
      >
        <option value="" disabled>Select role</option>
        {available.map((role) => <option key={role}>{role}</option>)}
      </Select>
      <Button
        size="sm"
        variant={chosen ? 'primary' : 'outline'}
        aria-label="Assign Role"
        disabled={disabled || !chosen}
        onClick={() => onAssign(chosen)}
      >
        <span>Assign <span className="@min-[44rem]/list:@max-[58rem]/list:sr-only">Role</span></span>
      </Button>
    </div>
  );
}

function AccountMenu({ user, onAction, disabled }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" disabled={disabled} aria-label={`Account actions for ${user.email}`}>
          <Ellipsis />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onSelect={() => onAction('status')}>
          {user.enabled ? <UserRoundMinus /> : <UserRoundCheck />}
          {user.enabled ? 'Deactivate user' : 'Activate user'}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem destructive onSelect={() => onAction('delete')}>
          <Trash2 /> Remove user
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

const userListKey = ['owner', 'auth-users'];

export function UserRoleManager() {
  const qc = useQueryClient();
  const { user: signedIn } = useAuth();
  const { pushToast } = useToast();
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(20);
  const [search, setSearch] = useState('');
  const [pendingOnly, setPendingOnly] = useState(false);
  const [status, setStatus] = useState('');
  const [confirmation, setConfirmation] = useState(null);

  const params = {
    page,
    size,
    q: search.trim() || undefined,
    pendingRole: pendingOnly || undefined,
    enabled: status === '' ? undefined : status === 'active',
  };
  const usersQuery = useQuery({
    queryKey: [...userListKey, params],
    queryFn: ({ signal }) => ownerApi.listAuthUsers(params, signal),
    retry: (count, error) => ![401, 403].includes(error.status) && count < 1,
    placeholderData: (prev) => prev,
  });

  const result = usersQuery.data;
  const totalItems = result?.totalElements ?? result?.totalItems ?? 0;
  const totalPages = result?.totalPages ?? Math.ceil(totalItems / size);
  // A role or status change can remove the last row on a filtered page.
  if (usersQuery.isSuccess && !usersQuery.isPlaceholderData && page > 0 && page >= totalPages) {
    setPage(Math.max(0, totalPages - 1));
  }

  const update = useMutation({
    mutationFn: (action) => action.run(),
    onSuccess: (_, action) => {
      setConfirmation(null);
      pushToast({ title: action.success, description: action.user.email, tone: 'success' });
      return qc.invalidateQueries({ queryKey: userListKey });
    },
    onError: (error) => {
      pushToast({ title: 'Could not update user', description: error.message, tone: 'error' });
    },
  });

  function confirmAccountChange(user, action) {
    if (action === 'delete') {
      setConfirmation({
        user,
        label: 'Remove user',
        consequences: 'This permanently deletes the login and its roles. To block sign-in temporarily, deactivate the user instead.',
        run: () => ownerApi.deleteAuthUser(user.id),
        success: 'User removed',
      });
    } else {
      setConfirmation({
        user,
        label: user.enabled ? 'Deactivate user' : 'Activate user',
        consequences: user.enabled
          ? 'This blocks new sign-ins and session renewals. You can reactivate the account later.'
          : 'This restores login access with the existing roles. Email verification still applies.',
        tone: user.enabled ? 'warning' : 'primary',
        run: () => ownerApi.setAuthUserEnabled(user.id, !user.enabled),
        success: user.enabled ? 'User deactivated' : 'User activated',
      });
    }
  }

  const busy = update.isPending || usersQuery.isPlaceholderData;
  const isSelf = (user) => user.id === signedIn.authUserId;
  const identity = (user) => <UserIdentity user={user} self={isSelf(user)} />;
  const accountStatus = (user) => (
    <div className="flex flex-wrap items-center gap-1.5">
      <Badge tone={user.enabled ? 'success' : 'neutral'} className="border-transparent">
        <span className="size-1.5 rounded-full bg-current" />
        {user.enabled ? 'Active' : 'Inactive'}
      </Badge>
      {!user.emailVerified && (
        <Button
          size="sm"
          variant="link"
          className="text-amber-800 underline sm:min-h-6"
          disabled={busy}
          title="Email unverified"
          onClick={() => update.mutate({
            user, run: () => ownerApi.verifyAuthUserEmail(user.id), success: 'Email verified',
          })}
        >
          Verify email
        </Button>
      )}
    </div>
  );
  const roles = (user) => (
    <div className="flex flex-wrap items-center gap-1.5">
      {!user.roles.some((role) => SCHOOL_ROLES.includes(role)) && <Badge tone="warning">Needs role</Badge>}
      {user.roles.map((role) => (
        <Badge key={role} tone={roleBadgeTone(role)} className="gap-0 border-transparent py-0 pr-1">
          {role}
          {isSelf(user) && role === 'ADMIN' ? <span className="w-1" /> : (
            <button
              type="button"
              aria-label={`Remove ${role} from ${user.email}`}
              className="ml-0.5 inline-flex size-7 cursor-pointer items-center justify-center rounded-full hover:bg-black/10 focus-visible:outline-2 focus-visible:-outline-offset-2 disabled:opacity-50 sm:size-6"
              disabled={busy}
              onClick={() => setConfirmation({
                user, label: `Remove ${role}`,
                consequences: 'The user will lose the access granted by this role.',
                run: () => ownerApi.revokeAuthUserRole(user.id, role),
                success: `Removed ${role}`,
              })}
            >
              <X className="size-3.5" />
            </button>
          )}
        </Badge>
      ))}
    </div>
  );
  const actions = (user) => (
    <div className="flex items-center gap-1">
      <AssignRole
        user={user}
        disabled={busy}
        onAssign={(role) => update.mutate({
          user, run: () => ownerApi.grantAuthUserRole(user.id, role), success: `Assigned ${role}`,
        })}
      />
      <AccountMenu user={user} disabled={busy || isSelf(user)} onAction={(action) => confirmAccountChange(user, action)} />
    </div>
  );
  const columns = [
    { key: 'user', header: 'User', className: 'w-[28%]', render: identity },
    { key: 'status', header: 'Status', className: 'w-[16%] @max-[58rem]/list:w-24', render: accountStatus },
    { key: 'roles', header: 'Assigned roles', render: roles },
    { key: 'actions', header: 'Actions', className: 'w-72 @max-[58rem]/list:w-60', render: actions },
  ];

  function resetFilters() {
    setPendingOnly(false);
    setStatus('');
    setSearch('');
    setPage(0);
  }

  const denied = usersQuery.isError && [401, 403].includes(usersQuery.error.status);
  const filtered = Boolean(params.q || pendingOnly || status);
  return (
    <section aria-label="User accounts">
      <div className="flex flex-wrap items-center gap-2 p-3 max-sm:gap-1.5 max-sm:p-2">
        {!denied && (
          <>
            <SearchBar
              value={search}
              onChange={(q) => { setSearch(q); setPage(0); }}
              aria-label="Search users by name or email"
              placeholder="Search by name or email"
              className="basis-[calc(100%-3.5rem)] sm:basis-44 sm:max-w-sm"
            />
            <Select
              value={status}
              aria-label="Account status"
              onChange={(event) => { setStatus(event.target.value); setPage(0); }}
              className="w-auto px-2 sm:text-xs max-sm:order-2 max-sm:flex-1 max-sm:px-1"
            >
              <option value="">All statuses</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </Select>
            <Button
              size="sm"
              variant="outline"
              aria-label="Pending school role"
              aria-pressed={pendingOnly}
              className="max-sm:order-3 max-sm:flex-1 max-sm:px-2 max-[360px]:[&_svg]:hidden sm:min-h-9 aria-pressed:border-amber-300 aria-pressed:bg-amber-50 aria-pressed:text-amber-950"
              onClick={() => { setPendingOnly(!pendingOnly); setPage(0); }}
            >
              {pendingOnly ? <Check /> : <Clock3 />} <span>Pending<span className="max-sm:sr-only"> school role</span></span>
            </Button>
          </>
        )}
        <Button
          variant="ghost"
          size="icon"
          className="ml-auto text-muted-foreground max-sm:order-1"
          aria-label="Refresh"
          title="Refresh"
          disabled={usersQuery.isFetching}
          onClick={() => void usersQuery.refetch()}
        >
          <RefreshCw className={usersQuery.isFetching ? 'animate-spin' : ''} />
        </Button>
        {usersQuery.isSuccess && (
          <AddUser onCreated={(user) => {
            pushToast({ title: 'User created', description: user.email, tone: 'success' });
            resetFilters();
            // Filtered counts cannot predict the new user's position in the full list.
            if (filtered) setSearch(user.email);
            else setPage(Math.floor(totalItems / size));
            void qc.invalidateQueries({ queryKey: userListKey });
          }} />
        )}
      </div>
      {denied ? (
        <p role="alert" className="mx-3 mb-3 rounded-md bg-amber-50 p-3 text-sm text-amber-950">
          Your account does not have permission to manage users.
        </p>
      ) : usersQuery.isError ? (
        <ErrorState error={usersQuery.error} onRetry={() => void usersQuery.refetch()} />
      ) : (
        <DataTable
          compact
          className="[&_td]:py-2"
          columns={columns}
          data={result?.items ?? []}
          rowKey={(user) => user.id}
          loading={usersQuery.isLoading}
          emptyTitle="No users yet"
          emptyDescription="Add a user to create the first login."
          hasFilters={filtered}
          onClearFilters={resetFilters}
          mobileCardRender={(user) => (
            <div className="space-y-2 py-1">
              <div className="flex flex-wrap items-center justify-between gap-1">
                {identity(user)}
                {accountStatus(user)}
              </div>
              {roles(user)}
              {actions(user)}
            </div>
          )}
          pageInfo={{ page: result?.page ?? page, size, totalItems, totalPages }}
          pageSizeControl={
            <label className="flex items-center gap-2 whitespace-nowrap">
              Rows per page
              <Select
                value={size}
                onChange={(event) => { setSize(Number(event.target.value)); setPage(0); }}
                className="w-auto px-2 sm:min-h-8 sm:text-xs"
              >
                {[10, 20, 50, 100].map((n) => <option key={n}>{n}</option>)}
              </Select>
            </label>
          }
          onPageChange={setPage}
        />
      )}
      {confirmation && (
        <ConfirmDialog
          open
          onOpenChange={(open) => { if (!open && !update.isPending) setConfirmation(null); }}
          title={`${confirmation.label}?`}
          description={<span className="[overflow-wrap:anywhere]">{confirmation.user.email}</span>}
          consequences={confirmation.consequences}
          confirmLabel={confirmation.label}
          dismissLabel="Cancel"
          tone={confirmation.tone ?? 'danger'}
          loading={update.isPending}
          onConfirm={() => update.mutate(confirmation)}
        />
      )}
    </section>
  );
}
