import { TouchableOpacity, View, type TouchableOpacityProps, type ViewProps } from 'react-native';
import { cardSurface, UI } from '~/shared/styles';

interface CardProps extends ViewProps {
  flush?: boolean;
}

const inset = { padding: UI.padding };

export function Card({ flush, style, ...props }: CardProps) {
  return <View {...props} style={[!flush && inset, style, cardSurface]} />;
}

export function TouchableCard({
  flush,
  style,
  ...props
}: TouchableOpacityProps & Pick<CardProps, 'flush'>) {
  return <TouchableOpacity {...props} style={[!flush && inset, style, cardSurface]} />;
}
