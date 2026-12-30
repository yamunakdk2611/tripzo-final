'use client';

import { Plus, Search } from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';

import { Field, Select } from '@/components/common/form';
import { ConfirmDialog, Modal } from '@/components/common/Modal';
import { StatusBadge } from '@/components/common/StatusBadge';
import { EmptyState, ErrorState, LoadingState } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { buttonVariants } from '@/components/ui/button-variants';
import { ResourceForm } from '@/features/admin/components/ResourceForm';
import { adminService } from '@/features/admin/services/admin';
import { buildPayload, initialValues } from '@/features/admin/utils/fields';
import { useRequest } from '@/hooks/useRequest';
import { formatDate, formatDateTime, formatMoney } from '@/lib/format';
import { errorMessage } from '@/services/api';

function cellValue(column, row) {
  return column.render ? column.render(row) : row[column.key];
}

function cellText(column, row) {
  const value = cellValue(column, row);
  return value === null || value === undefined ? '' : String(value);
}

function Cell({ column, row }) {
  const value = cellValue(column, row);
  if (column.type === 'badge') return <StatusBadge status={value} />;
  if (column.type === 'money') return formatMoney(value, row.currency);
  if (column.type === 'date') return formatDate(value);
  if (column.type === 'datetime') return formatDateTime(value);
  if (value === null || value === undefined || value === '') return <span className="text-ink/40">—</span>;
  return column.mono ? <span className="font-mono text-xs">{String(value)}</span> : String(value);
}

/**
 * One table-with-dialogs for every admin resource. Behaviour comes entirely from the resource
 * config: columns, create form, row actions (each with its own form) and an optional remove step.
 */
export function ResourceManager({ config, headingLevel = 'h1' }) {
  const Heading = headingLevel;
  const list = useRequest(() => adminService.list(config.path), [config.path]);
  const lookupMap = config.lookups;
  const lookupRequest = useRequest(() => adminService.lookups(lookupMap), [config.path], { enabled: Boolean(lookupMap) });

  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('');
  const [filters, setFilters] = useState({});
  const [dialog, setDialog] = useState(null);
  const [removing, setRemoving] = useState(false);

  const rows = useMemo(() => list.data || [], [list.data]);
  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return rows.filter((row) => {
      if (status && String(row[config.statusFilter.key]) !== status) return false;
      if (config.filters?.some((filter) => filters[filter.key] && String(row[filter.key]) !== filters[filter.key])) return false;
      if (!needle) return true;
      return config.columns.some((column) => cellText(column, row).toLowerCase().includes(needle));
    });
  }, [rows, query, status, filters, config.columns, config.statusFilter, config.filters]);

  const close = () => setDialog(null);
  const lookupsReady = !lookupMap || Boolean(lookupRequest.data);

  async function submitForm(fields, method, path, values, mode, success) {
    await adminService.save(method, path, buildPayload(fields, values, mode));
    toast.success(success);
    close();
    list.reload();
  }

  async function confirmRemove() {
    setRemoving(true);
    try {
      await adminService.remove(config.remove.path(dialog.row));
      toast.success(config.remove.success);
      close();
      list.reload();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setRemoving(false);
    }
  }

  const actionFields = (action) => (action.useCreateFields ? config.create.fields : action.fields);
  const formDialog = dialog?.type === 'create' || dialog?.type === 'action';

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Heading className="text-2xl font-bold tracking-tight text-navy">{config.title}</Heading>
          <p className="mt-1 max-w-2xl text-sm text-ink/65">{config.description}</p>
        </div>
        {config.create ? (
          <Button variant="accent" onClick={() => setDialog({ type: 'create' })}>
            <Plus /> {config.create.label}
          </Button>
        ) : null}
      </div>

      <div className="mt-6 flex flex-wrap items-end gap-3">
        <label className="relative block min-w-56 flex-1 sm:max-w-sm">
          <span className="sr-only">Search {config.title}</span>
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-leaf" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search this table"
            className="h-11 w-full rounded-xl border border-line bg-white pl-10 pr-4 text-sm font-medium focus:border-leaf focus:outline-none focus:ring-4 focus:ring-leaf/15"
          />
        </label>
        {config.statusFilter ? (
          <Field label="Status" className="w-48">
            <Select value={status} onChange={(event) => setStatus(event.target.value)} className="h-11">
              <option value="">All</option>
              {config.statusFilter.options.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
          </Field>
        ) : null}
        {config.filters?.map((filter) => (
          <Field key={filter.key} label={filter.label} className={filter.type === 'date' ? 'w-44' : 'w-56'}>
            {filter.type === 'date' ? (
              <input
                type="date"
                value={filters[filter.key] || ''}
                onChange={(event) => setFilters((current) => ({ ...current, [filter.key]: event.target.value }))}
                className="h-11 w-full rounded-xl border border-line bg-white px-3 text-sm font-medium focus:border-leaf focus:outline-none focus:ring-4 focus:ring-leaf/15"
              />
            ) : (
              <Select value={filters[filter.key] || ''} onChange={(event) => setFilters((current) => ({ ...current, [filter.key]: event.target.value }))} className="h-11">
                <option value="">All routes</option>
                {[...new Set(rows.map((row) => row[filter.key]).filter(Boolean))].sort().map((value) => <option key={value} value={value}>{value}</option>)}
              </Select>
            )}
          </Field>
        ))}
      </div>

      <div className="mt-5">
        {list.loading ? <LoadingState rows={4} /> : null}
        {list.error ? <ErrorState message={errorMessage(list.error)} onRetry={list.reload} /> : null}
        {!list.loading && !list.error && visible.length === 0 ? (
          <EmptyState
            title={rows.length === 0 ? 'Nothing here yet' : 'No rows match your filters'}
            description={rows.length === 0 && config.create ? `Use “${config.create.label}” to add the first one.` : undefined}
          />
        ) : null}

        {!list.loading && !list.error && visible.length > 0 ? (
          <div className="overflow-x-auto rounded-2xl bg-white ring-1 ring-line">
            <table className="w-full min-w-max text-left text-sm">
              <thead className="border-b border-line bg-mist text-xs font-bold text-navy">
                <tr>
                  {config.columns.map((column) => (
                    <th key={column.key} scope="col" className="whitespace-nowrap px-4 py-3">
                      {column.label}
                    </th>
                  ))}
                  <th scope="col" className="px-4 py-3 text-right">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line/60">
                {visible.map((row, index) => (
                  <tr key={row.id ?? index} className="hover:bg-paper">
                    {config.columns.map((column) => (
                      <td key={column.key} className="whitespace-nowrap px-4 py-3 font-medium text-ink/85">
                        <Cell column={column} row={row} />
                      </td>
                    ))}
                    <td className="whitespace-nowrap px-4 py-3">
                      <div className="flex justify-end gap-2">
                        {(config.links || []).map((link) => (
                          <Link key={link.label} href={link.href(row)} className={buttonVariants({ variant: 'outline', size: 'sm' })}>
                            {link.label}
                          </Link>
                        ))}
                        {(config.actions || [])
                          .filter((action) => (action.when ? action.when(row) : true))
                          .map((action) => (
                            <Button key={action.key} variant="outline" size="sm" onClick={() => setDialog({ type: 'action', action, row })}>
                              {action.label}
                            </Button>
                          ))}
                        {config.remove && (config.remove.when ? config.remove.when(row) : true) ? (
                          <Button variant="ghost" size="sm" className="text-navy hover:bg-mist" onClick={() => setDialog({ type: 'remove', row })}>
                            {config.remove.label}
                          </Button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </div>

      <Modal
        open={formDialog}
        onClose={close}
        title={dialog?.type === 'create' ? config.create?.title : dialog?.action?.title}
        size="lg"
      >
        {formDialog && lookupRequest.error ? (
          <ErrorState className="mb-5" message={errorMessage(lookupRequest.error)} onRetry={lookupRequest.reload} />
        ) : null}
        {dialog?.type === 'create' ? (
          <ResourceForm
            key="create"
            fields={config.create.fields}
            mode="create"
            initial={initialValues(config.create.fields, null, config.create.defaults)}
            lookups={lookupRequest.data || {}}
            lookupsReady={lookupsReady}
            submitLabel="Create"
            onCancel={close}
            onSubmit={(values) => submitForm(config.create.fields, 'POST', config.create.path || config.path, values, 'create', config.create.success || 'Created successfully.')}
          />
        ) : null}
        {dialog?.type === 'action' ? (
          <ResourceForm
            key={`${dialog.action.key}-${dialog.row.id}`}
            fields={actionFields(dialog.action)}
            mode="edit"
            initial={initialValues(actionFields(dialog.action), dialog.row)}
            lookups={lookupRequest.data || {}}
            lookupsReady={lookupsReady}
            submitLabel="Save"
            onCancel={close}
            onSubmit={(values) =>
              submitForm(actionFields(dialog.action), dialog.action.method, dialog.action.path(dialog.row), values, 'edit', dialog.action.success)
            }
          />
        ) : null}
      </Modal>

      <ConfirmDialog
        open={dialog?.type === 'remove'}
        title={config.remove?.title}
        message={dialog?.type === 'remove' ? config.remove.message(dialog.row) : ''}
        confirmLabel={config.remove?.label}
        danger
        loading={removing}
        onConfirm={confirmRemove}
        onClose={close}
      />
    </div>
  );
}
