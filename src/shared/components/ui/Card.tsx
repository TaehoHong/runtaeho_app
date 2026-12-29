import { TouchableOpacity, View, type TouchableOpacityProps, type ViewProps } from 'react-native';
import { cardSurface, UI } from '~/shared/styles';

interface CardProps extends ViewProps {
  flush?: boolean;
  subtle?: boolean;
}

const subtleSurface = { ...cardSurface, backgroundColor: UI.background };
const inset = { padding: UI.padding };

export function Card({ flush, subtle, style, ...props }: CardProps) {
  return <View {...props} style={[!flush && inset, style, subtle ? subtleSurface : cardSurface]} />;
}

export function TouchableCard({
  flush,
  style,
  ...props
}: TouchableOpacityProps & Pick<CardProps, 'flush'>) {
  return <TouchableOpacity {...props} style={[!flush && inset, style, cardSurface]} />;
}
