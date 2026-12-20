import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { FEATURES_GRANTED_BY, featureLabel, notGranted, type Feature } from '@/config/features';
import { useFeature } from '@/store/useSessionStore';
import { toast } from './ui';

interface Props {
  feature: Feature;
  children: ReactNode;
  /** Leave the control out entirely instead of showing it disabled. */
  hidden?: boolean;
}

/**
 * Renders a control for accounts that hold `feature`. Others see it dimmed, and a tap
 * explains which feature is missing, as the web app's GrantedControl does.
 */
export function GrantedControl({ feature, children, hidden }: Props) {
  const granted = useFeature(feature);
  if (granted) return <>{children}</>;
  if (hidden) return null;
  const refusal = notGranted(featureLabel(feature));
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: true }}
      accessibilityHint={refusal}
      onPress={() => toast.show(`${refusal} ${FEATURES_GRANTED_BY}`)}
    >
      <View pointerEvents="none" style={styles.dimmed}>
        {children}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({ dimmed: { opacity: 0.45 } });
