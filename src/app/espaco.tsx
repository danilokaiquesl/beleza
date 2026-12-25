import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { formatPhone, isValidPhone } from '@/domain/publicBooking';
import { useMimo } from '@/store/useMimo';
import { Button, Field, Page } from '@/ui/kit';
import { toast } from '@/ui/Toast';

// Ajustes > Seu espaço: nome, WhatsApp e chave Pix. Só vale depois de salvar.

export default function Espaco() {
  const { settings, updateSettings } = useMimo();
  const [business, setBusiness] = useState(settings.businessName);
  const [owner, setOwner] = useState(settings.ownerName);
  const [phone, setPhone] = useState(settings.whatsapp ?? '');
  const [pix, setPix] = useState(settings.pixKey ?? '');
  // sem nome do espaço, o app acharia que a conta é nova e abriria os primeiros passos
  const noName = !business.trim();
  const phoneBad = !!phone && !isValidPhone(phone);

  const save = () => {
    updateSettings({
      businessName: business.trim(),
      ownerName: owner.trim(),
      whatsapp: phone || undefined,
      pixKey: pix.trim() || undefined,
    });
    toast('Dados do espaço salvos');
    if (router.canGoBack()) router.back();
    else router.replace('/ajustes');
  };

  return (
    <Page draft footer={<Button label="Salvar" onPress={save} disabled={noName || phoneBad} />}>
      <View style={{ gap: 14 }}>
        <Field label="Nome do espaço" value={business} onChangeText={setBusiness} maxLength={60} error={noName ? 'Coloque o nome do espaço.' : undefined} />
        <Field label="Seu nome" value={owner} onChangeText={setOwner} maxLength={60} />
        <Field
          label="Seu WhatsApp"
          value={phone}
          onChangeText={(t) => setPhone(formatPhone(t))}
          placeholder="(11) 90000-0000"
          keyboardType="phone-pad"
          error={phoneBad ? 'Coloque o DDD e o número.' : undefined}
          hint="Aparece como “Falar com você” nas páginas da cliente."
        />
        <Field label="Chave Pix (para o sinal)" value={pix} onChangeText={setPix} autoCapitalize="none" />
      </View>
    </Page>
  );
}
