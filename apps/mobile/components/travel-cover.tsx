import Svg, { Circle, Line } from 'react-native-svg';
import { routeMark } from '../lib/travel-art';
import { colors } from '../lib/appearance';

export function TravelCover({ count }: { count: number }) {
  const nodes = routeMark(count);
  return (
    <Svg width="100%" height={18} viewBox="0 0 100 14" accessible={false}>
      {nodes.length > 1 && (
        <Line x1={5} y1={7} x2={95} y2={7} stroke="#BEC3C5" strokeWidth={1} />
      )}
      {nodes.map(({ x, end }, i) => (
        <Circle
          key={i}
          cx={x}
          cy={7}
          r={end ? 3.9 : 2.8}
          stroke={colors.subtle}
          strokeWidth={1.5}
          fill={end ? colors.ink : colors.muted}
        />
      ))}
    </Svg>
  );
}
