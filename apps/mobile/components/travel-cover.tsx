import { memo } from 'react';
import { SvgXml } from 'react-native-svg';
import { coverIndex, covers } from '../lib/travel-art';

export const TravelCover = memo(function TravelCover({
  region,
  id,
}: {
  region: string;
  id: number;
}) {
  return (
    <SvgXml xml={covers[coverIndex(region, id)]!} width="100%" height="100%" />
  );
});
