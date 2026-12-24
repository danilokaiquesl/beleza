import { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Pressable, View } from 'react-native';

import { addPhoto, loadLink, loadPhotos, MAX_PHOTOS, removePhoto, type LinkPhoto } from '@/lib/booking';
import { uid } from '@/store/useMimo';
import { useAccount } from '@/sync/engine';
import { confirmAction } from '@/ui/confirm';
import { Icon } from '@/ui/Icon';
import { Button, Card, Empty, Page } from '@/ui/kit';
import { pickPhoto, storySupported } from '@/ui/story/StoryPreview';
import { Text } from '@/ui/Text';
import { toast } from '@/ui/Toast';
import { C, T } from '@/ui/theme';

/** Diminui a foto antes de enviar: abre rápido no celular da cliente. */
function shrink(img: HTMLImageElement, max = 1200): Promise<Blob> {
  const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement('canvas');
  c.width = Math.round(img.naturalWidth * k);
  c.height = Math.round(img.naturalHeight * k);
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
  return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('Essa foto não abriu. Tente outra.'))), 'image/jpeg', 0.82));
}

export default function Fotos() {
  const session = useAccount((a) => a.session);
  const [photos, setPhotos] = useState<LinkPhoto[] | null | undefined>(session ? undefined : null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!session) return;
    let alive = true;
    loadPhotos()
      .then((p) => alive && setPhotos(p))
      .catch(() => {
        if (!alive) return;
        setErr('Não deu para carregar as fotos. Confira a internet.');
        setPhotos((p) => p ?? []);
      });
    return () => {
      alive = false;
    };
  }, [session, tick]);

  const add = async () => {
    const p = await pickPhoto();
    if (!p) return;
    setBusy(true);
    setErr('');
    try {
      const link = await loadLink();
      if (!link) throw new Error('Seu link ainda está sendo criado. Tente em um minuto.');
      await addPhoto(link.link.business_id, uid(), await shrink(p.img), photos?.length ?? 0);
      setTick((n) => n + 1);
      toast('Foto no link');
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Não deu para enviar a foto.');
    } finally {
      setBusy(false);
    }
  };

  const remove = (p: LinkPhoto) =>
    confirmAction('Tirar esta foto?', 'Ela sai da página que a cliente vê.', 'Tirar', async () => {
      try {
        await removePhoto(p);
        setPhotos((l) => l?.filter((x) => x.id !== p.id));
      } catch {
        setErr('Não deu para tirar a foto. Confira a internet.');
      }
    });

  if (photos === undefined) {
    return (
      <Page>
        <ActivityIndicator color={C.lip} />
      </Page>
    );
  }
  if (photos === null) {
    return (
      <Page>
        <Empty icon="photo" text={session ? 'As fotos do link ainda não foram ligadas no banco. Rode a migração 0009 no Supabase.' : 'As fotos ficam na nuvem. Entre na sua conta para enviar.'} />
      </Page>
    );
  }
  const full = photos.length >= MAX_PHOTOS;

  return (
    <Page headAction footer={storySupported ? <Button icon="plus" label={busy ? 'Enviando…' : full ? `Limite de ${MAX_PHOTOS} fotos` : 'Adicionar foto'} onPress={add} disabled={busy || full} /> : undefined}>
      <View style={{ gap: 20 }}>
        <Text style={T.sub}>
          Mostre seus melhores trabalhos na página em que a cliente marca. Use só fotos de quem autorizou.
        </Text>
        {err ? <Text role="alert" style={[T.sub, { color: C.bad.fg }]}>{err}</Text> : null}
        {!storySupported ? (
          <Card>
            <Text style={T.sub}>Para enviar fotos, abra o Me Mimei pelo navegador.</Text>
          </Card>
        ) : null}
        {photos.length ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            {photos.map((p, i) => (
              <View key={p.id} style={{ width: '48%', aspectRatio: 0.8 }}>
                <Image source={{ uri: p.url }} accessibilityLabel={`Foto ${i + 1}`} style={{ width: '100%', height: '100%', borderRadius: 18, backgroundColor: C.soft }} />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Tirar a foto ${i + 1}`}
                  onPress={() => remove(p)}
                  hitSlop={6}
                  style={{ position: 'absolute', top: 8, right: 8, width: 36, height: 36, borderRadius: 18, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center' }}
                >
                  <Icon name="close" size={18} />
                </Pressable>
              </View>
            ))}
          </View>
        ) : (
          <Empty icon="photo" text="Nenhuma foto ainda. Três ou quatro já deixam a página com a sua cara." />
        )}
      </View>
    </Page>
  );
}
