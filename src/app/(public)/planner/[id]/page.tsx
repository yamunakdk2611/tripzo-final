import { notFound } from 'next/navigation';

import SavedPlanPage from '@/features/planner/components/SavedPlanPage';

export const metadata = { title: 'Trip plan' };

export default async function Page({ params }: PageProps<'/planner/[id]'>) {
  const { id } = await params;
  if (!/^[a-f0-9]{24}$/.test(id)) notFound();
  return <SavedPlanPage id={id} />;
}
