'use client';

import { Container } from '@/components/common/Container';
import { ErrorState } from '@/components/common/states';
import { PageBannerVisual } from '@/features/content/components/PageBannerVisual';
import { pageBannerService } from '@/features/content/services/banners';
import { useRequest } from '@/hooks/useRequest';
import { errorMessage } from '@/services/api';

export function PageBanner({ pageKey }) {
  const { data, error, loading, reload } = useRequest(
    () => pageBannerService.forPage(pageKey),
    [pageKey],
  );

  if (loading) {
    return (
      <Container className="pt-12 sm:pt-14">
        <div
          role="status"
          aria-busy="true"
          aria-label="Loading page promotion"
          className="min-h-96 animate-pulse rounded-2xl bg-line"
        >
          <span className="sr-only">Loading page promotion</span>
        </div>
      </Container>
    );
  }

  if (error) {
    return (
      <Container className="pt-12 sm:pt-14">
        <ErrorState message={errorMessage(error)} onRetry={reload} />
      </Container>
    );
  }

  if (!data) return null;

  return (
    <Container className="pt-12 sm:pt-14">
      <PageBannerVisual banner={data} />
    </Container>
  );
}
