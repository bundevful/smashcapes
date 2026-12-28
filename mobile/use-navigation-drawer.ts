import { createContext, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, PanResponder, Platform, useWindowDimensions } from 'react-native';

export const HorizontalScroll = createContext<React.MutableRefObject<boolean> | null>(null);

const dragThreshold = 9;
const settleDistance = 0.35;
const flickVelocity = 0.55;

export function useNavigationDrawer(allowSwipe: boolean, edgeTop: number) {
  const { width: windowWidth } = useWindowDimensions();
  const width = Math.min(304, windowWidth * 0.85);
  const progress = useRef(new Animated.Value(0)).current;
  const position = useRef(0);
  const dragStart = useRef(0);
  const touchStart = useRef({ x: 0, y: 0 });
  const dragDistance = useRef(0);
  const scrolling = useRef(false);
  const mode = useRef<'closed' | 'opening' | 'open' | 'closing' | 'dragging'>('closed');
  const animation = useRef<Animated.CompositeAnimation | null>(null);
  const reduced = useRef(false);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    let active = true;
    void AccessibilityInfo.isReduceMotionEnabled().then(value => { if (active) reduced.current = value; }).catch(() => {});
    const preference = AccessibilityInfo.addEventListener('reduceMotionChanged', value => { reduced.current = value; });
    const listener = progress.addListener(({ value }) => { position.current = value; });
    return () => {
      active = false;
      preference.remove();
      progress.removeListener(listener);
      animation.current?.stop();
    };
  }, [progress]);

  const settle = useCallback((open: boolean, after?: () => void) => {
    const current = mode.current;
    if (open && (current === 'open' || current === 'opening') ||
      !open && (current === 'closed' || current === 'closing')) return;
    mode.current = open ? 'opening' : 'closing';
    animation.current?.stop();
    if (open) setVisible(true);
    const transition = Animated.timing(progress, {
      toValue: open ? 1 : 0,
      duration: reduced.current ? 0 : open ? 205 : 185,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: Platform.OS !== 'web',
      isInteraction: false,
    });
    animation.current = transition;
    transition.start(({ finished }) => {
      if (!finished) return;
      animation.current = null;
      mode.current = open ? 'open' : 'closed';
      if (!open) setVisible(false);
      after?.();
    });
  }, [progress]);

  const open = useCallback(() => settle(true), [settle]);
  const close = useCallback((after?: () => void) => settle(false, after), [settle]);

  const pan = useMemo(() => {
    const follow = (pageX: number) => {
      dragDistance.current = pageX - touchStart.current.x;
      progress.setValue(Math.max(0, Math.min(1, dragStart.current + dragDistance.current / width)));
    };
    return PanResponder.create({
      onStartShouldSetPanResponderCapture: ({ nativeEvent }) => {
        scrolling.current = false;
        if ((nativeEvent.touches?.length ?? 1) === 1) {
          touchStart.current = { x: nativeEvent.pageX, y: nativeEvent.pageY };
        }
        return false;
      },
      onMoveShouldSetPanResponderCapture: ({ nativeEvent }, gesture) => {
        const { x, y } = touchStart.current;
        const dx = nativeEvent.pageX - x;
        const dy = nativeEvent.pageY - y;
        if (gesture.numberActiveTouches > 1 || Math.abs(dx) < dragThreshold || Math.abs(dx) <= Math.abs(dy) * 1.4) return false;
        if (mode.current === 'closed') return allowSwipe && !scrolling.current && dx > 0 && y > edgeTop;
        return dx < 0 && (mode.current === 'open' || mode.current === 'opening');
      },
      onPanResponderGrant: ({ nativeEvent }) => {
        dragStart.current = mode.current === 'closed' ? 0 : position.current;
        mode.current = 'dragging';
        animation.current?.stop();
        setVisible(true);
        follow(nativeEvent.pageX);
      },
      onPanResponderMove: ({ nativeEvent }) => follow(nativeEvent.pageX),
      onPanResponderRelease: (_, { vx }) => {
        const dx = dragDistance.current;
        const position = dragStart.current + dx / width;
        const open = Math.abs(vx) >= flickVelocity && Math.abs(dx) >= dragThreshold
          ? vx > 0
          : dragStart.current < 0.5 ? position >= settleDistance : position > 1 - settleDistance;
        settle(open);
      },
      onPanResponderTerminate: () => settle(dragStart.current >= 0.5),
      onPanResponderTerminationRequest: () => false,
    });
  }, [allowSwipe, edgeTop, progress, settle, width]);

  useEffect(() => {
    if (!visible || Platform.OS !== 'web') return;
    const previousFocus = document.activeElement as HTMLElement | null;
    const getControls = () => Array.from(document.querySelectorAll<HTMLElement>('[data-testid="navigation-drawer"] [tabindex="0"]'));
    getControls()[0]?.focus();
    function handleKey(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        close();
      }
      if (event.key !== 'Tab') return;
      const controls = getControls();
      const first = controls[0];
      const last = controls.at(-1);
      if (event.shiftKey && (document.activeElement === first || !controls.includes(document.activeElement as HTMLElement))) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && (document.activeElement === last || !controls.includes(document.activeElement as HTMLElement))) {
        event.preventDefault();
        first?.focus();
      }
    }
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('keydown', handleKey);
      previousFocus?.focus();
    };
  }, [close, visible]);

  return { width, progress, visible, open, close, scrolling, panHandlers: pan.panHandlers };
}
