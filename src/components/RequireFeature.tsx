import type { ReactNode } from 'react';
import { FEATURES_GRANTED_BY, featureLabel, notGranted, type Feature } from '@/config/features';
import { useFeature } from '@/store/useSessionStore';
import { EmptyState, Screen } from './ui';

/** A whole screen for accounts that hold `feature`; others see why it is closed, not a form the server will refuse. */
export function RequireFeature({ feature, children }: { feature: Feature; children: ReactNode }) {
  const granted = useFeature(feature);
  if (granted) return <>{children}</>;
  return (
    <Screen>
      <EmptyState title={notGranted(featureLabel(feature))} description={FEATURES_GRANTED_BY} />
    </Screen>
  );
}
