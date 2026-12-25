'use client';

import { useState } from 'react';
import { toast } from 'sonner';

import { ConfirmDialog, Modal } from '@/components/common/Modal';
import { EmptyState, ErrorState, LoadingState } from '@/components/common/states';
import { StatusBadge } from '@/components/common/StatusBadge';
import { RemoteImage } from '@/components/common/RemoteImage';
import { Button } from '@/components/ui/button';
import { buttonVariants } from '@/components/ui/button-variants';
import { BannerEditor } from '@/features/admin/components/BannerEditor';
import { adminService } from '@/features/admin/services/admin';
import { PAGE_BANNER_PAGES } from '@/lib/banner-pages';
import { endpoints } from '@/services/endpoints';
import { errorMessage } from '@/services/api';
import { useRequest } from '@/hooks/useRequest';
import { formatDateTime } from '@/lib/format';

function pageName(pageKey) {
  return PAGE_BANNER_PAGES.find((page) => page.key === pageKey)?.label || pageKey;
}

export default function BannerManagementPage() {
  const list = useRequest(() => adminService.list(endpoints.admin.banners), []);
  const [editor, setEditor] = useState(null);
  const [removing, setRemoving] = useState(null);
  const [pendingId, setPendingId] = useState(null);
  const banners = list.data || [];

  async function save(values) {
    const isEditing = editor?.type === 'edit';
    await adminService.save(
      isEditing ? 'PUT' : 'POST',
      isEditing ? endpoints.admin.banner(editor.banner.id) : endpoints.admin.banners,
      values,
    );
    toast.success(isEditing ? 'Banner updated' : 'Banner created');
    setEditor(null);
    list.reload();
  }

  async function toggleActive(banner) {
    setPendingId(banner.id);
    try {
      await adminService.setBannerActive(banner.id, !banner.isActive);
      toast.success(banner.isActive ? 'Banner deactivated' : 'Banner activated');
      list.reload();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setPendingId(null);
    }
  }

  async function deleteBanner() {
    setPendingId(removing.id);
    try {
      await adminService.remove(endpoints.admin.banner(removing.id));
      toast.success('Banner deleted');
      setRemoving(null);
      list.reload();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setPendingId(null);
    }
  }

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-navy">Banner management</h1>
          <p className="mt-1 max-w-2xl text-sm text-ink/65">
            Manage the promotional banners shown on each Tripzo page.
          </p>
        </div>
        <Button variant="accent" onClick={() => setEditor({ type: 'create' })}>Add banner</Button>
      </div>

      <div className="mt-6">
        {list.loading ? <LoadingState rows={4} /> : null}
        {list.error ? <ErrorState message={errorMessage(list.error)} onRetry={list.reload} /> : null}
        {!list.loading && !list.error && banners.length === 0 ? (
          <EmptyState title="No banners yet" description="Add a banner for a page to get started." />
        ) : null}
        {!list.loading && !list.error && banners.length > 0 ? (
          <div className="overflow-x-auto rounded-2xl bg-white ring-1 ring-line">
            <table className="w-full min-w-[850px] text-left text-sm">
              <thead className="border-b border-line bg-mist text-xs font-bold text-navy">
                <tr>
                  <th scope="col" className="px-4 py-3">Page</th>
                  <th scope="col" className="px-4 py-3">Image</th>
                  <th scope="col" className="px-4 py-3">Title</th>
                  <th scope="col" className="px-4 py-3">Status</th>
                  <th scope="col" className="px-4 py-3">Order</th>
                  <th scope="col" className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line/60">
                {banners.map((banner) => (
                  <tr key={banner.id} className="hover:bg-paper">
                    <td className="whitespace-nowrap px-4 py-3 font-bold text-navy">{pageName(banner.pageKey)}</td>
                    <td className="px-4 py-3">
                      <div className="relative size-20 overflow-hidden rounded-lg bg-mist">
                        <RemoteImage src={banner.backgroundImage} alt="" className="size-full" />
                      </div>
                    </td>
                    <td className="max-w-72 px-4 py-3 font-semibold text-ink/85">
                      <span className="block truncate">{banner.title}</span>
                      <span className="mt-1 block truncate text-xs font-normal text-ink/60">{banner.subtitle}</span>
                      <span className="mt-1 block text-[11px] font-normal text-ink/50">
                        Created {formatDateTime(banner.createdAt)} · updated {formatDateTime(banner.updatedAt)}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={banner.isActive ? 'active' : 'inactive'} />
                    </td>
                    <td className="px-4 py-3">{banner.displayOrder}</td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          className={buttonVariants({ variant: 'outline', size: 'sm' })}
                          onClick={() => setEditor({ type: 'edit', banner })}
                        >
                          Edit
                        </button>
                        <Button variant="outline" size="sm" disabled={pendingId === banner.id} onClick={() => toggleActive(banner)}>
                          {banner.isActive ? 'Deactivate' : 'Activate'}
                        </Button>
                        <Button variant="ghost" size="sm" className="text-navy hover:bg-mist" onClick={() => setRemoving(banner)}>
                          Delete
                        </Button>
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
        open={Boolean(editor)}
        onClose={() => setEditor(null)}
        title={editor?.type === 'edit' ? 'Edit banner' : 'Add banner'}
        size="lg"
      >
        {editor ? (
          <BannerEditor
            key={editor.type === 'edit' ? editor.banner.id : 'create'}
            banner={editor.type === 'edit' ? editor.banner : null}
            onCancel={() => setEditor(null)}
            onSave={save}
          />
        ) : null}
      </Modal>

      <ConfirmDialog
        open={Boolean(removing)}
        title="Delete this banner?"
        message={removing ? `“${removing.title}” will no longer be available on ${pageName(removing.pageKey)}.` : ''}
        confirmLabel="Delete"
        danger
        loading={pendingId === removing?.id}
        onConfirm={deleteBanner}
        onClose={() => setRemoving(null)}
      />
    </div>
  );
}
