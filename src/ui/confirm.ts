import { Alert, Platform } from 'react-native';

/**
 * Pergunta antes de uma ação que não dá para desfazer. No web usa o confirm do
 * navegador (o Alert do React Native não aparece lá).
 */
export function confirmAction(title: string, msg: string, okLabel: string, onOk: () => void) {
  if (Platform.OS === 'web') {
    if (globalThis.confirm?.(`${title}\n\n${msg}`)) onOk();
    return;
  }
  Alert.alert(title, msg, [
    { text: 'Cancelar', style: 'cancel' },
    { text: okLabel, style: 'destructive', onPress: onOk },
  ]);
}
