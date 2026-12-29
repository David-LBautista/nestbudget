import { Pressable, type PressableProps } from 'react-native';
import { SymbolView, type SymbolViewProps } from 'expo-symbols';

type IconButtonProps = PressableProps & {
  label: string;
  symbol: SymbolViewProps['name'];
};

export function IconButton({ label, symbol, ...props }: IconButtonProps) {
  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="button"
      className="h-10 w-10 items-center justify-center rounded-full active:bg-app-divider"
      {...props}
    >
      <SymbolView name={symbol} size={20} tintColor="#18181b" />
    </Pressable>
  );
}
