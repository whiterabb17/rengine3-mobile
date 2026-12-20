import { useIsFocused } from '@react-navigation/native';
import { geoDistance, geoGraticule10, geoOrthographic, geoPath, type GeoPermissibleObjects } from 'd3-geo';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, AppState, Pressable, View } from 'react-native';
import Svg, { Circle, G, Path } from 'react-native-svg';
import { feature } from 'topojson-client';
import type { GeometryCollection, Topology } from 'topojson-specification';
import { countryGeo } from '@/config/country-geo';
import topology from '@/data/land-110m.json';
import { useColors } from '@/theme/ThemeProvider';

// Ported from rengine3 frontend/src/lib/components/scans/results/overview/globe.svelte.

export interface GlobeEntry {
  code: string;
  count: number;
}

interface Props {
  entries: GlobeEntry[];
  size?: number;
  activeCode?: string | null;
  onPick?: (code: string) => void;
}

const SPIN_SECONDS = 20;
const MAX_FRAME_MS = 100;
const DRAW_MS = 1000 / 30;
const MIN_R = 2.25;
const MAX_R = 5.5;
const HIT_R = 14;
const INSET = 10;
const DEFAULT_VIEW: [number, number] = [-20, 25];
const RING_STEP = 3;
const RINGS = [
  { inc: 24, precess: 96 },
  { inc: 58, precess: -132 },
  { inc: -38, precess: 168 },
];

function ringLine(inc: number, node: number): GeoPermissibleObjects {
  const i = (inc * Math.PI) / 180;
  const coordinates: [number, number][] = [];
  for (let t = 0; t <= 360; t += RING_STEP) {
    const a = (t * Math.PI) / 180;
    coordinates.push([
      node + (Math.atan2(Math.cos(i) * Math.sin(a), Math.cos(a)) * 180) / Math.PI,
      (Math.asin(Math.sin(i) * Math.sin(a)) * 180) / Math.PI,
    ]);
  }
  return { type: 'LineString', coordinates };
}

const topo = topology as unknown as Topology<{ land: GeometryCollection }>;
const LAND = feature(topo, topo.objects.land) as GeoPermissibleObjects;
const GRATICULE = geoGraticule10();
const SPHERE: GeoPermissibleObjects = { type: 'Sphere' };

/** Spins only while visible, focused and foregrounded; holding a finger on it pauses the spin. */
function useSpinClock(): [number, (held: boolean) => void] {
  const focused = useIsFocused();
  const [clock, setClock] = useState(0);
  const [reduced, setReduced] = useState(false);
  const [active, setActive] = useState(AppState.currentState === 'active');
  const seconds = useRef(0);
  const held = useRef(false);

  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then(setReduced);
    const motion = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced);
    const app = AppState.addEventListener('change', (s) => setActive(s === 'active'));
    return () => {
      motion.remove();
      app.remove();
    };
  }, []);

  useEffect(() => {
    if (!focused || !active || reduced) return;
    let frame = 0;
    let last = performance.now();
    let drawn = 0;
    const step = (now: number) => {
      if (!held.current) seconds.current += Math.min(now - last, MAX_FRAME_MS) / 1000;
      last = now;
      if (now - drawn >= DRAW_MS) {
        drawn = now;
        setClock(seconds.current);
      }
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [focused, active, reduced]);

  return [clock, (h) => (held.current = h)];
}

export function Globe({ entries, size = 220, activeCode = null, onPick }: Props) {
  const c = useColors();
  const series = c.chart[0];
  const [clock, hold] = useSpinClock();

  const plotted = useMemo(
    () =>
      entries
        .map((e) => ({ ...e, geo: countryGeo(e.code) }))
        .filter((e): e is GlobeEntry & { geo: NonNullable<ReturnType<typeof countryGeo>> } => !!e.geo),
    [entries],
  );
  const peak = Math.max(1, ...plotted.map((p) => p.count));
  const lead = plotted.reduce<(typeof plotted)[number] | undefined>(
    (top, p) => (!top || p.count > top.count ? p : top),
    undefined,
  );
  const anchor = lead?.geo.lonLat ?? DEFAULT_VIEW;
  const tilt = plotted.length
    ? plotted.reduce((n, p) => n + p.geo.lonLat[1], 0) / plotted.length / 2
    : DEFAULT_VIEW[1];

  const spin = ((clock / SPIN_SECONDS) * 360) % 360;
  const rotate: [number, number] = [-anchor[0] + spin, -tilt];
  const projection = geoOrthographic()
    .rotate(rotate)
    .fitExtent(
      [
        [INSET, INSET],
        [size - INSET, size - INSET],
      ],
      SPHERE,
    );
  const draw = geoPath(projection);
  const sphere = draw(SPHERE) ?? '';
  const grid = draw(GRATICULE) ?? '';
  const land = draw(LAND) ?? '';
  const radius = projection.scale();
  const center: [number, number] = [-rotate[0], -rotate[1]];
  const mid = size / 2;

  const dots = plotted
    .map((p) => {
      const xy = projection(p.geo.lonLat);
      const front = geoDistance(p.geo.lonLat, center) < Math.PI / 2;
      return xy && front
        ? {
            code: p.code,
            name: p.geo.name,
            count: p.count,
            x: xy[0],
            y: xy[1],
            r: MIN_R + Math.sqrt(p.count / peak) * (MAX_R - MIN_R),
          }
        : null;
    })
    .filter((d): d is NonNullable<typeof d> => d !== null)
    .sort((a, b) => b.r - a.r);

  const rings = RINGS.map((r, i) => ({
    i,
    d: draw(ringLine(r.inc, -spin + (((clock / r.precess) * 360) % 360))) ?? '',
  })).filter((r) => r.d);

  return (
    <Pressable
      onPressIn={() => hold(true)}
      onPressOut={() => hold(false)}
      accessibilityRole="image"
      accessibilityLabel={`Addresses by country, ${plotted.length} countries`}
    >
      <View style={{ width: size, height: size }}>
        <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
          <Circle cx={mid} cy={mid} r={radius + 6} fill="none" stroke={series} strokeWidth={4} opacity={0.05} />
          <Circle cx={mid} cy={mid} r={radius + 2.5} fill="none" stroke={series} strokeWidth={3} opacity={0.1} />
          <Path d={sphere} fill={series} opacity={0.1} />
          <Path d={grid} fill="none" stroke={c.border} strokeWidth={0.5} opacity={0.8} />
          <Path d={land} fill={c.mutedForeground} opacity={0.45} />
          <Path d={sphere} fill="none" stroke={c.border} strokeWidth={1} />
          {rings.map((ring) => (
            <Path key={ring.i} d={ring.d} fill="none" stroke={series} strokeWidth={0.75} opacity={0.2} />
          ))}
          {dots.map((dot) => {
            const active = activeCode === dot.code;
            return (
              <G key={dot.code} onPress={onPick ? () => onPick(dot.code) : undefined}>
                <Circle cx={dot.x} cy={dot.y} r={HIT_R} fill="transparent" />
                <Circle
                  cx={dot.x}
                  cy={dot.y}
                  r={dot.r + 3.5}
                  fill="none"
                  stroke={series}
                  strokeWidth={1}
                  opacity={active ? 0.55 : 0.2}
                />
                <Circle cx={dot.x} cy={dot.y} r={dot.r} fill={series} stroke={c.background} strokeWidth={0.75} />
              </G>
            );
          })}
        </Svg>
      </View>
    </Pressable>
  );
}
