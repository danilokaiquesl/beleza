import makeQr from 'qrcode-generator';
import { useMemo, useState } from 'react';
import { Platform, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';

import { Button } from './kit';
import { Text } from './Text';
import { T } from './theme';

const INK = '#2A0A14';
const QUIET = 4; // margem branca que o leitor precisa

/** QR code do link, para colar no espelho ou no cartão. */
export function QrCode({ url, fileName }: { url: string; fileName: string }) {
  const [msg, setMsg] = useState('');
  const { d, n, cells } = useMemo(() => {
    const qr = makeQr(0, 'M');
    qr.addData(url);
    qr.make();
    const count = qr.getModuleCount();
    const on: [number, number][] = [];
    for (let y = 0; y < count; y++) for (let x = 0; x < count; x++) if (qr.isDark(y, x)) on.push([x + QUIET, y + QUIET]);
    return { n: count + QUIET * 2, cells: on, d: on.map(([x, y]) => `M${x} ${y}h1v1h-1z`).join('') };
  }, [url]);

  const download = () => {
    const px = Math.floor(1200 / n);
    const c = document.createElement('canvas');
    c.width = c.height = px * n;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.fillStyle = INK;
    for (const [x, y] of cells) ctx.fillRect(x * px, y * px, px, px);
    const a = document.createElement('a');
    a.href = c.toDataURL('image/png');
    a.download = `${fileName}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setMsg('Imagem salva. Imprima e deixe perto do espelho.');
  };

  return (
    <View style={{ alignItems: 'center', gap: 12 }}>
      <View accessible accessibilityRole="image" accessibilityLabel="QR code do seu link" style={{ borderRadius: 18, overflow: 'hidden' }}>
        <Svg width={200} height={200} viewBox={`0 0 ${n} ${n}`}>
          <Rect width={n} height={n} fill="#FFFFFF" />
          <Path d={d} fill={INK} />
        </Svg>
      </View>
      {Platform.OS === 'web' ? <Button small kind="secondary" icon="qr" label="Baixar QR code" onPress={download} /> : null}
      {msg ? <Text style={T.sub}>{msg}</Text> : null}
    </View>
  );
}
