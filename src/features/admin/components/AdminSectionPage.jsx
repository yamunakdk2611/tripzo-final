'use client';

import { ResourceManager } from '@/features/admin/components/ResourceManager';
import { RESOURCES } from '@/features/admin/config/resources';

export default function AdminSectionPage({ section }) {
  return <ResourceManager config={RESOURCES[section]} />;
}
