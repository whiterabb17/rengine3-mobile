import Svg, { Path, Rect } from 'react-native-svg';
import { BRAND_BLUE } from '@/theme/tokens';

// The rengine3 favicon mark from frontend/src/app.html.
export function Logo({ size = 32 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 32 32">
      <Rect width={32} height={32} rx={7} fill={BRAND_BLUE} />
      <Path
        d="M12.5 23.5V11.5M12.5 17.5c0-3.6 2.4-6 6-6h1.5"
        fill="none"
        stroke="#fff"
        strokeWidth={3.4}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}
