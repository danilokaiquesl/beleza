import type { Appointment } from '@/domain/types';
import { myBookingUrl } from '@/lib/booking';
import { useNotices } from '@/lib/notices';
import { syncNow, useAccount } from '@/sync/engine';

/**
 * Link em que a cliente confirma, troca ou desmarca o próprio horário. Só vai na
 * mensagem quando a nuvem já tem essa página e quando é a cliente quem falta
 * confirmar (pedido ou troca feita por ela espera o sim da dona).
 */
export function useClientLink() {
  const on = useAccount((s) => s.extras && !!s.session);
  const notices = useNotices((s) => s.items);
  /** Só para mostrar na prévia. */
  const peek = (a: Appointment): string | undefined => {
    if (!on) return undefined;
    const hers = a.source === 'link' || notices.some((n) => n.appointment_id === a.id && n.kind === 'remarcou');
    return a.status === 'agendado' && hers ? undefined : myBookingUrl(a.id);
  };
  /** Vai na mensagem: o horário precisa estar na nuvem quando ela abrir. */
  const open = (a: Appointment): string | undefined => {
    const url = peek(a);
    if (url) syncNow();
    return url;
  };
  return { peek, open };
}
