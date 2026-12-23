import { createContext, useContext } from 'react';
import { StyleSheet, Text as RNText, type TextProps, type TextStyle } from 'react-native';

import { F } from './theme';

// Texto do app na Red Hat Text. Cada peso é um arquivo de fonte, então o
// fontWeight do estilo vira a família certa (sem negrito falso do navegador).

const Nested = createContext(false);

function family(weight: TextStyle['fontWeight']): string {
  const n = weight === 'bold' ? 700 : weight === 'normal' || weight == null ? 400 : Number(weight);
  if (n >= 700) return F.bold;
  if (n >= 600) return F.semi;
  if (n >= 500) return F.medium;
  return F.text;
}

export function Text({ style, ...props }: TextProps) {
  const nested = useContext(Nested);
  const flat = (StyleSheet.flatten(style) ?? {}) as TextStyle;
  // texto dentro de texto herda a letra de fora, a menos que peça um peso
  const own = flat.fontFamily || (nested && flat.fontWeight == null);
  return (
    <Nested.Provider value>
      <RNText {...props} style={own ? flat : { ...flat, fontFamily: family(flat.fontWeight), fontWeight: 'normal' }} />
    </Nested.Provider>
  );
}
