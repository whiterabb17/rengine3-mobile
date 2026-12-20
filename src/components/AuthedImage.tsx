import { Image, type ImageContentFit } from 'expo-image';
import { ImageOff } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useColors } from '@/theme/ThemeProvider';
import { radius } from '@/theme/tokens';
import { authedSource, refreshIfUnauthorized } from '@/utils/files';

export const SCREENSHOT_PATH = '/media/screenshot';

interface Props {
  /** A screenshot path relative to the server's media root, as `screenshot_path` fields carry it. */
  path: string;
  style?: StyleProp<ViewStyle>;
  contentFit?: ImageContentFit;
  onPress?: () => void;
  accessibilityLabel?: string;
}

/** A server screenshot loaded with the session bearer; an expired token is refreshed once. */
export function AuthedImage({ path, style, contentFit = 'cover', onPress, accessibilityLabel }: Props) {
  const c = useColors();
  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState(false);
  // Re-read the token on each attempt so a refresh takes effect.
  const source = authedSource(SCREENSHOT_PATH, { path, attempt: attempt || undefined });

  const onError = async () => {
    if (attempt > 0) {
      setFailed(true);
      return;
    }
    if (
      await refreshIfUnauthorized(SCREENSHOT_PATH, { path }, source?.headers.Authorization ?? '', source?.serverId)
    ) {
      setAttempt(1);
    }
    else setFailed(true);
  };

  const frame = [styles.frame, { backgroundColor: c.muted, borderColor: c.border }, style];
  if (!source || failed) {
    return (
      <View style={[frame, styles.center]} accessibilityLabel="Screenshot unavailable">
        <ImageOff size={20} color={c.mutedForeground} />
      </View>
    );
  }

  const image = (
    <Image
      source={source}
      style={StyleSheet.absoluteFill}
      contentFit={contentFit}
      transition={120}
      cachePolicy="memory"
      recyclingKey={path}
      onError={() => void onError()}
      accessibilityLabel={accessibilityLabel ?? 'Screenshot'}
    />
  );

  if (!onPress) return <View style={frame}>{image}</View>;
  return (
    <Pressable style={frame} onPress={onPress} accessibilityRole="imagebutton">
      {image}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  frame: { overflow: 'hidden', borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth },
  center: { alignItems: 'center', justifyContent: 'center' },
});
