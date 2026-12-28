import { Text } from 'react-native';
import { formatShoppingReply } from './shopping-chat';
import { styles } from './ui';

export function ShoppingText({ value }: { value: string }) {
  return <Text selectable style={styles.text}>
    {formatShoppingReply(value).split(/(\*\*[^*]+\*\*)/).map((part, index) =>
      part.startsWith('**') && part.endsWith('**')
        ? <Text key={index} style={{ fontWeight: '700' }}>{part.slice(2, -2)}</Text>
        : part,
    )}
  </Text>;
}
