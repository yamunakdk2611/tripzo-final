import { notFound } from 'next/navigation';

import AdminSectionPage from '@/features/admin/components/AdminSectionPage';
import BannerManagementPage from '@/features/admin/components/BannerManagementPage';
import SettingsPage from '@/features/admin/components/SettingsPage';
import { RESOURCES } from '@/features/admin/config/resources';

interface SectionPageProps {
  params: Promise<{ section: string }>;
}

export async function generateMetadata({ params }: SectionPageProps) {
  const { section } = await params;
  const resource = RESOURCES[section as keyof typeof RESOURCES];
  return {
    title:
      resource?.title ||
      (section === 'settings' ? 'Settings' : section === 'banners' ? 'Banner management' : 'Admin'),
  };
}

export default async function Page({ params }: SectionPageProps) {
  const { section } = await params;
  if (section === 'settings') return <SettingsPage />;
  if (section === 'banners') return <BannerManagementPage />;
  if (!RESOURCES[section as keyof typeof RESOURCES]) notFound();
  return <AdminSectionPage section={section} />;
}
