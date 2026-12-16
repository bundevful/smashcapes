import React, { useEffect, useImperativeHandle, useRef } from 'react';
import { Animated, PanResponder, Platform, StyleSheet, View } from 'react-native';
import type { GestureResponderEvent, ViewStyle } from 'react-native';
import { theme } from './ui';

type Pose = { x: number; y: number; scale: number };
const initial = { x: 0, y: 0, scale: 1 };
const defaultMinZoom = 0.35;
const maxZoom = 2;
const clamp = (value: number, minimum: number, maximum: number) => Math.min(maximum, Math.max(minimum, value));

function fingers(event: GestureResponderEvent) {
  const [a, b] = event.nativeEvent.touches ?? [];
  if (!a || !b) return null;
  return { x: (a.pageX + b.pageX) / 2, y: (a.pageY + b.pageY) / 2,
    gap: Math.max(1, Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY)) };
}

export type BracketCamera = { fit: () => void; reset: () => void; reveal: (x: number, y: number) => void };

export function BracketViewport({ width, height, children, camera }: {
  width: number; height: number; children: React.ReactNode; camera: React.Ref<BracketCamera>;
}) {
  const pose = useRef<Pose>(initial);
  const frame = useRef({ width: 0, height: 0 });
  const pane = useRef<React.ComponentRef<typeof View>>(null);
  const origin = useRef({ x: 0, y: 0 });
  const canvas = useRef({ width, height });
  canvas.current = { width, height };
  const fittedScale = useRef(1);
  const minimum = useRef(defaultMinZoom);
  const x = useRef(new Animated.Value(0)).current;
  const y = useRef(new Animated.Value(0)).current;
  const scale = useRef(new Animated.Value(1)).current;
  const drag = useRef({ x: 0, y: 0, dx: 0, dy: 0 });
  const pinch = useRef<{ fingers: NonNullable<ReturnType<typeof fingers>>; pose: Pose } | null>(null);

  function apply(value: Pose) {
    const next = {
      ...value,
      x: clamp(value.x, Math.min(0, frame.current.width - canvas.current.width * value.scale), 0),
      y: clamp(value.y, Math.min(0, frame.current.height - canvas.current.height * value.scale), 0),
    };
    pose.current = next;
    x.setValue(next.x);
    y.setValue(next.y);
    scale.setValue(next.scale);
  }

  useEffect(() => {
    if (!frame.current.width) return;
    const fitted = Math.min(1, frame.current.width / width);
    minimum.current = Math.min(defaultMinZoom, fitted);
    fittedScale.current = fitted;
    apply(pose.current);
  }, [width, height]);

  useImperativeHandle(camera, () => ({
    fit: () => apply({ ...initial, scale: fittedScale.current }),
    reset: () => apply(initial),
    reveal: (left, top) => {
      const size = Math.max(1, pose.current.scale);
      apply({ x: 18 - left * size, y: 30 - top * size, scale: size });
    },
  }));

  const pan = useRef(PanResponder.create({
    onMoveShouldSetPanResponderCapture: (_, gesture) => gesture.numberActiveTouches > 1 || Math.hypot(gesture.dx, gesture.dy) > 5,
    onPanResponderGrant: (_, gesture) => {
      drag.current = { ...pose.current, dx: gesture.dx, dy: gesture.dy };
      pinch.current = null;
      pane.current?.measureInWindow((left, top) => { origin.current = { x: left, y: top }; });
    },
    onPanResponderMove: (event, gesture) => {
      const touches = fingers(event);
      if (touches) {
        pinch.current ??= { fingers: touches, pose: pose.current };
        const base = pinch.current;
        const nextScale = clamp(base.pose.scale * touches.gap / base.fingers.gap, minimum.current, maxZoom);
        const anchorX = base.fingers.x - origin.current.x;
        const anchorY = base.fingers.y - origin.current.y;
        apply({
          x: touches.x - origin.current.x - (anchorX - base.pose.x) * nextScale / base.pose.scale,
          y: touches.y - origin.current.y - (anchorY - base.pose.y) * nextScale / base.pose.scale,
          scale: nextScale,
        });
        return;
      }
      if (pinch.current) {
        pinch.current = null;
        drag.current = { ...pose.current, dx: gesture.dx, dy: gesture.dy };
      }
      const start = drag.current;
      apply({ ...pose.current, x: start.x + gesture.dx - start.dx, y: start.y + gesture.dy - start.dy });
    },
    onPanResponderTerminationRequest: () => false,
  })).current;

  return (
    <View ref={pane} style={[local.viewport, Platform.OS === 'web' && ({ touchAction: 'none', userSelect: 'none' } as ViewStyle)]}
      onLayout={event => {
        frame.current = event.nativeEvent.layout;
        const fitted = Math.min(1, frame.current.width / canvas.current.width);
        if (fitted > 0) {
          minimum.current = Math.min(defaultMinZoom, fitted);
          fittedScale.current = fitted;
        }
        apply(pose.current);
      }} {...pan.panHandlers}>
      <Animated.View style={{ position: 'absolute', width, height, transform: [{ translateX: x }, { translateY: y }] }}>
        <Animated.View style={{ width, height, transformOrigin: 'top left', transform: [{ scale }] }}>
          {children}
        </Animated.View>
      </Animated.View>
    </View>
  );
}

const local = StyleSheet.create({
  viewport: { flex: 1, minHeight: 100, overflow: 'hidden', backgroundColor: theme.inset },
});
