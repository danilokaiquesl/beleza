import { GreatVibes_400Regular } from '@expo-google-fonts/great-vibes';
import { InstrumentSerif_400Regular, InstrumentSerif_400Regular_Italic, useFonts } from '@expo-google-fonts/instrument-serif';
import { useEffect, useRef, useState } from 'react';
import { Image, Platform, StyleSheet, View } from 'react-native';

import { Button, Card } from '@/ui/kit';
import { Text } from '@/ui/Text';
import { C, T } from '@/ui/theme';

import { BODY, DISPLAY, H, SCRIPT, SERIF, SERIF_I, W, type Photo } from './draw';

// Prévia do story e os botões de compartilhar/baixar. A imagem é desenhada num
// canvas fora da tela (1080×1920) e mostrada pequena aqui.

export const storySupported = Platform.OS === 'web' && typeof document !== 'undefined';

/** Carrega as fontes da marca e espera o navegador ter elas prontas para o canvas. */
export function useStoryFonts(): boolean {
  const [loaded] = useFonts({ InstrumentSerif_400Regular, InstrumentSerif_400Regular_Italic, GreatVibes_400Regular });
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!loaded || !storySupported) return;
    let alive = true;
    Promise.all([SERIF, SERIF_I, SCRIPT, DISPLAY, BODY].map((f) => document.fonts.load(`64px "${f}"`)))
      .catch(() => undefined)
      .then(() => alive && setReady(true));
    return () => {
      alive = false;
    };
  }, [loaded]);
  return ready;
}

/** Abre a galeria/câmera do celular (web) e devolve a foto pronta para o canvas. */
export function pickPhoto(): Promise<Photo | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.onchange = () => {
      const file = input.files?.[0];
      if (!file) return resolve(null);
      const img = new window.Image();
      img.onload = () => resolve({ img, shiftY: 0, zoom: 1 });
      img.onerror = () => resolve(null);
      img.src = URL.createObjectURL(file);
    };
    input.click();
  });
}

type Draw = (ctx: CanvasRenderingContext2D) => void;

export function StoryPreview({ draw, deps, fileName, shareText }: { draw: Draw; deps: unknown[]; fileName: string; shareText?: string }) {
  const fonts = useStoryFonts();
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const ready = useRef<Blob | null>(null);
  const [uri, setUri] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!storySupported || !fonts) return;
    const t = setTimeout(() => {
      if (!canvas.current) {
        canvas.current = document.createElement('canvas');
        canvas.current.width = W;
        canvas.current.height = H;
      }
      const ctx = canvas.current.getContext('2d');
      if (!ctx) return;
      ctx.reset?.();
      ctx.clearRect(0, 0, W, H);
      draw(ctx);
      setUri(canvas.current.toDataURL('image/jpeg', 0.8));
      // o arquivo fica pronto antes do toque: o Safari só abre o compartilhar
      // se for chamado direto do toque, sem esperar nada no meio
      ready.current = null;
      canvas.current.toBlob((b) => (ready.current = b), 'image/png');
    }, 120);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fonts, ...deps]);

  if (!storySupported) {
    return (
      <Card style={{ gap: 6 }}>
        <Text style={T.title}>Abra pelo Mimo na web</Text>
        <Text style={T.sub}>Por enquanto a imagem do story é gerada no Mimo instalado pelo navegador (mimo-beleza.pages.dev).</Text>
      </Card>
    );
  }

  const download = () => {
    const b = ready.current;
    if (!b) return setMsg('A imagem ainda está sendo montada. Tente de novo em um segundo.');
    const url = URL.createObjectURL(b);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${fileName}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    setMsg('Imagem salva. No Instagram, crie um story e escolha a foto na galeria.');
  };

  const share = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const b = ready.current;
      if (!b) return download();
      const file = new File([b], `${fileName}.png`, { type: 'image/png' });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], text: shareText });
      } else {
        download();
      }
    } catch (e) {
      // fechar a folha de compartilhar não é erro
      if (!(e instanceof Error && e.name === 'AbortError')) setMsg('Não deu para compartilhar daqui. Use "Baixar imagem".');
    } finally {
      setBusy(false);
    }
  };

  const canShare = typeof navigator !== 'undefined' && !!navigator.share;

  return (
    <View style={{ gap: 12 }}>
      <View style={s.frame}>
        {uri ? <Image source={{ uri }} style={s.img} resizeMode="contain" accessibilityLabel="Prévia do story" /> : <Text style={T.sub}>Montando a prévia…</Text>}
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {canShare ? (
          <View style={{ flex: 1 }}>
            <Button icon="send" label={busy ? 'Abrindo…' : 'Compartilhar'} onPress={share} disabled={!uri || busy} />
          </View>
        ) : null}
        <View style={{ flex: 1 }}>
          <Button kind={canShare ? 'secondary' : 'primary'} label="Baixar imagem" onPress={download} disabled={!uri} />
        </View>
      </View>
      {msg ? <Text style={T.sub}>{msg}</Text> : null}
    </View>
  );
}

const PREVIEW_W = 270;
const s = StyleSheet.create({
  frame: {
    alignSelf: 'center',
    width: PREVIEW_W,
    height: (PREVIEW_W * H) / W,
    borderRadius: 18,
    overflow: 'hidden',
    backgroundColor: C.fill2,
    borderWidth: 1,
    borderColor: C.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  img: { width: '100%', height: '100%' },
});
