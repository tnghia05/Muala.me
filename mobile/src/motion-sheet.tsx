import { createContext, useCallback, useContext, useEffect, useRef, type ReactNode } from 'react';
import { Modal, StyleSheet, type ModalProps, type StyleProp, type ViewStyle } from 'react-native';
import { GestureDetector, GestureHandlerRootView, usePanGesture } from 'react-native-gesture-handler';
import Animated, {
  cancelAnimation, useAnimatedStyle, useSharedValue, withSpring, withTiming, type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { easeSheet, useReducedMotion } from './motion';
import { resistedDrag, shouldDismissSheet } from './motion-math';

type SheetProps = Omit<ModalProps, 'onRequestClose' | 'animationType'> & {
  onRequestClose: () => void; locked?: boolean;
};
const SheetContext = createContext<{
  close: () => void; locked: boolean; dim: SharedValue<number>;
} | null>(null);

// Android presents each Modal in a separate native window. Give each one its own gesture root.
export function SheetModal({ visible = true, children, locked = false, onRequestClose, ...props }: SheetProps) {
  const dim = useSharedValue(1);
  const callback = useRef(onRequestClose);
  useEffect(() => { callback.current = onRequestClose; }, [onRequestClose]);
  const close = useCallback(() => { if (!locked) callback.current(); }, [locked]);
  const style = useAnimatedStyle(() => ({ opacity: dim.get() }));
  if (!visible) return null;
  return <Modal {...props} visible transparent animationType="none" onRequestClose={close}>
    <GestureHandlerRootView style={s.full}>
      <SheetContext.Provider value={{ close, locked, dim }}>
        <Animated.View style={[s.full, style]}>{children}</Animated.View>
      </SheetContext.Provider>
    </GestureHandlerRootView>
  </Modal>;
}

export function SheetPanel({ children, style }: { children: ReactNode; style: StyleProp<ViewStyle> }) {
  const { close, locked, dim } = useContext(SheetContext)!;
  const reduced = useReducedMotion();
  const height = useSharedValue(0);
  const y = useSharedValue(reduced ? 0 : 44);
  const start = useSharedValue(0);
  useEffect(() => {
    dim.set(reduced ? 1 : 0);
    dim.set(withTiming(1, { duration: 160, easing: easeSheet }));
    y.set(reduced ? 0 : withTiming(0, { duration: 260, easing: easeSheet }));
    return () => { cancelAnimation(y); cancelAnimation(dim); };
  }, [dim, reduced, y]);

  // Restrict dragging to the title/handle so lists, text inputs and product options still scroll.
  const drag = usePanGesture({
    enabled: !locked, hitSlop: { top: 0, height: 56 }, activeOffsetY: [-10, 10], failOffsetX: [-18, 18],
    onActivate: () => {
      cancelAnimation(y);
      cancelAnimation(dim);
      start.set(y.get());
    },
    onUpdate: e => {
      const h = Math.max(1, height.get());
      const distance = resistedDrag(start.get() + e.translationY, h);
      y.set(distance);
      dim.set(1 - Math.max(0, Math.min(1, distance / h)) * .65);
    },
    onDeactivate: e => {
      const h = height.get();
      const dismiss = !e.canceled && shouldDismissSheet(y.get(), e.velocityY, h);
      if (reduced) {
        y.set(0);
        dim.set(1);
        if (dismiss) scheduleOnRN(close);
        return;
      }
      dim.set(withTiming(dismiss ? 0 : 1, { duration: 175, easing: easeSheet }));
      y.set(withSpring(dismiss ? h : 0, {
        duration: 300, dampingRatio: dismiss ? 1 : .8, velocity: e.velocityY, overshootClamping: dismiss,
      }, finished => { if (dismiss && finished) scheduleOnRN(close); }));
    },
  });
  const move = useAnimatedStyle(() => ({ transform: [{ translateY: reduced ? 0 : y.get() }] }));
  return <GestureDetector gesture={drag}>
    <Animated.View accessibilityViewIsModal style={[style, move]} onLayout={e => height.set(e.nativeEvent.layout.height)}>
      {children}
    </Animated.View>
  </GestureDetector>;
}

const s = StyleSheet.create({ full: { flex: 1 } });
