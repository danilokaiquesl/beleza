import type { ReactNode } from 'react';
import { View } from 'react-native';

import { Button, Card, Toggle } from '@/ui/kit';
import { Text } from '@/ui/Text';
import { T } from '@/ui/theme';

import type { Photo } from './draw';
import { pickPhoto } from './StoryPreview';

/** Escolher foto e ajustar o recorte (subir/descer e aproximar). */
export function PhotoField({ label, sub, photo, onChange }: { label: string; sub?: string; photo?: Photo; onChange: (p?: Photo) => void }) {
  const choose = async () => {
    const p = await pickPhoto();
    if (p) onChange(p);
  };
  const nudge = (patch: Partial<Photo>) => photo && onChange({ ...photo, ...patch });
  return (
    <Card style={{ gap: 10 }}>
      <View style={{ gap: 2 }}>
        <Text style={T.title}>{label}</Text>
        {sub ? <Text style={T.sub}>{sub}</Text> : null}
      </View>
      {photo ? (
        <>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ flex: 1 }}><Button small kind="secondary" label="Subir" onPress={() => nudge({ shiftY: Math.max(-1, photo.shiftY - 0.25) })} /></View>
            <View style={{ flex: 1 }}><Button small kind="secondary" label="Descer" onPress={() => nudge({ shiftY: Math.min(1, photo.shiftY + 0.25) })} /></View>
            <View style={{ flex: 1 }}><Button small kind="secondary" label="Zoom +" onPress={() => nudge({ zoom: Math.min(3, photo.zoom + 0.2) })} /></View>
            <View style={{ flex: 1 }}><Button small kind="secondary" label="Zoom −" onPress={() => nudge({ zoom: Math.max(1, photo.zoom - 0.2) })} /></View>
          </View>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ flex: 1 }}><Button small kind="ghost" label="Trocar foto" onPress={choose} /></View>
            <View style={{ flex: 1 }}><Button small kind="ghost" label="Tirar" onPress={() => onChange(undefined)} /></View>
          </View>
        </>
      ) : (
        <Button small kind="secondary" icon="plus" label="Escolher foto" onPress={choose} />
      )}
    </Card>
  );
}

/** Linha com texto e liga/desliga. */
export function ToggleRow({ label, sub, value, onChange, children }: { label: string; sub?: string; value: boolean; onChange: (v: boolean) => void; children?: ReactNode }) {
  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ fontSize: 15, fontWeight: '500' }}>{label}</Text>
          {sub ? <Text style={T.sub}>{sub}</Text> : null}
        </View>
        <Toggle label={label} value={value} onChange={onChange} />
      </View>
      {value ? children : null}
    </View>
  );
}
