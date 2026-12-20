import { Share2, X } from 'lucide-react-native';
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColors } from '@/theme/ThemeProvider';
import { downloadAndShare } from '@/utils/files';
import { AuthedImage, SCREENSHOT_PATH } from './AuthedImage';
import { Text, toast } from './ui';

const MAX_SCALE = 6;

interface Props {
  path: string | null;
  title?: string;
  onClose: () => void;
}

/** Full-screen screenshot with pinch, pan, double-tap zoom and the system share sheet. */
export function ImageViewer({ path, title, onClose }: Props) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const [sharing, setSharing] = useState(false);

  const scale = useSharedValue(1);
  const savedScale = useSharedValue(1);
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const savedX = useSharedValue(0);
  const savedY = useSharedValue(0);

  const reset = () => {
    scale.value = withTiming(1);
    savedScale.value = 1;
    x.value = withTiming(0);
    y.value = withTiming(0);
    savedX.value = 0;
    savedY.value = 0;
  };

  const pinch = Gesture.Pinch()
    .onUpdate((e) => {
      scale.value = Math.min(MAX_SCALE, Math.max(1, savedScale.value * e.scale));
    })
    .onEnd(() => {
      savedScale.value = scale.value;
      if (scale.value <= 1) {
        x.value = withTiming(0);
        y.value = withTiming(0);
        savedX.value = 0;
        savedY.value = 0;
      }
    });

  const pan = Gesture.Pan()
    .averageTouches(true)
    .onUpdate((e) => {
      if (scale.value <= 1) return;
      x.value = savedX.value + e.translationX;
      y.value = savedY.value + e.translationY;
    })
    .onEnd(() => {
      savedX.value = x.value;
      savedY.value = y.value;
    });

  const doubleTap = Gesture.Tap()
    .numberOfTaps(2)
    .onEnd(() => {
      const next = scale.value > 1 ? 1 : 2.5;
      scale.value = withTiming(next);
      savedScale.value = next;
      if (next === 1) {
        x.value = withTiming(0);
        y.value = withTiming(0);
        savedX.value = 0;
        savedY.value = 0;
      }
    });

  const gesture = Gesture.Simultaneous(pinch, pan, doubleTap);
  const animated = useAnimatedStyle(() => ({
    transform: [{ translateX: x.value }, { translateY: y.value }, { scale: scale.value }],
  }));

  const close = () => {
    reset();
    onClose();
  };

  const share = async () => {
    if (!path) return;
    setSharing(true);
    try {
      const name = path.split('/').pop() || 'screenshot.png';
      await downloadAndShare(SCREENSHOT_PATH, name, { params: { path }, mimeType: 'image/png' });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Screenshot not shared.');
    } finally {
      setSharing(false);
    }
  };

  return (
    <Modal visible={!!path} animationType="fade" onRequestClose={close} statusBarTranslucent>
      <GestureHandlerRootView style={[styles.root, { backgroundColor: c.scrim }]}>
        <View style={[styles.bar, { paddingTop: insets.top + 8 }]}>
          <Pressable onPress={close} hitSlop={12} accessibilityLabel="Close">
            <X size={24} color={c.onScrim} />
          </Pressable>
          <Text numberOfLines={1} style={[styles.title, { color: c.onScrim }]}>
            {title ?? 'Screenshot'}
          </Text>
          <Pressable
            onPress={() => void share()}
            disabled={sharing}
            hitSlop={12}
            accessibilityLabel="Share screenshot"
            style={{ opacity: sharing ? 0.5 : 1 }}
          >
            <Share2 size={22} color={c.onScrim} />
          </Pressable>
        </View>
        {path ? (
          <GestureDetector gesture={gesture}>
            <Animated.View style={[styles.stage, animated]}>
              <AuthedImage path={path} contentFit="contain" style={styles.image} />
            </Animated.View>
          </GestureDetector>
        ) : null}
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    paddingHorizontal: 16,
    paddingBottom: 8,
    zIndex: 1,
  },
  title: { flex: 1 },
  stage: { flex: 1 },
  image: { flex: 1, borderWidth: 0, borderRadius: 0, backgroundColor: 'transparent' },
});
