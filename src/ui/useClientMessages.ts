import { useEffect, useState } from 'react';
import { Linking } from 'react-native';

import { whatsappLink } from '@/domain/clients';
import { buildMessage, type AppointmentMessage } from '@/domain/messages';
import { reminderKind } from '@/domain/reminders';
import type { Appointment } from '@/domain/types';
import { loadBookingUrl } from '@/lib/booking';
import { useMimo } from '@/store/useMimo';
import { useAccount } from '@/sync/engine';

import { useClientLink } from './useClientLink';

/** As mensagens prontas de um horário: o texto, para mostrar antes, e o envio pelo WhatsApp. */
export function useClientMessages(agendar?: string) {
  const { clients, services, settings, markReminded } = useMimo();
  const clientLink = useClientLink();
  const text = (kind: AppointmentMessage, a: Appointment, link: string | undefined) => {
    const client = clients.find((c) => c.id === a.clientId);
    return client ? buildMessage(kind, a, client, services, settings, { link, agendar }) : '';
  };
  const send = (kind: AppointmentMessage, a: Appointment) => {
    const client = clients.find((c) => c.id === a.clientId);
    if (client) Linking.openURL(whatsappLink(client.phone, text(kind, a, clientLink.open(a))));
  };
  return {
    preview: (kind: AppointmentMessage, a: Appointment) => text(kind, a, clientLink.peek(a)),
    send,
    /** Lembrete ou pedido de confirmação, conforme o que ela já respondeu. Fica marcada como lembrada. */
    remind: (a: Appointment) => {
      markReminded(a.id); // antes de enviar, para a marca já subir junto
      send(reminderKind(a), a);
    },
  };
}

/** O link de agendamento desta conta, se estiver ligado. Sem internet fica de fora da mensagem. */
export function useBookingUrl(): string | undefined {
  const session = useAccount((s) => !!s.session);
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    if (!session) return;
    let on = true;
    loadBookingUrl()
      .then((u) => on && setUrl(u))
      .catch(() => {});
    return () => {
      on = false;
    };
  }, [session]);
  return session ? url : undefined;
}
