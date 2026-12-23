import type { Appointment, ISODate, LoyaltyReward, Settings } from './types';

// Cartão fidelidade: um selo por visita concluída desde que ela ligou o cartão.
// Entregar o prêmio gasta os selos daquela meta; o que sobrou continua valendo.

export const DEFAULT_GOAL = 10;

export interface LoyaltyCard {
  /** selos no cartão atual (nunca passa da meta) */
  stamps: number;
  goal: number;
  left: number;
  ready: boolean;
  reward: string;
  delivered: number;
}

export function loyaltyCard(
  clientId: string,
  settings: Pick<Settings, 'loyaltyOn' | 'loyaltyGoal' | 'loyaltyReward' | 'loyaltySince'>,
  appts: Appointment[],
  rewards: LoyaltyReward[],
): LoyaltyCard | null {
  if (!settings.loyaltyOn) return null;
  const goal = Math.max(2, settings.loyaltyGoal ?? DEFAULT_GOAL);
  const since: ISODate = settings.loyaltySince ?? '0000-00-00';
  const visits = appts.filter((a) => a.clientId === clientId && a.status === 'concluido' && a.date >= since).length;
  const mine = rewards.filter((r) => r.clientId === clientId && r.date >= since);
  const open = Math.max(0, visits - mine.reduce((s, r) => s + r.stamps, 0));
  const stamps = Math.min(open, goal);
  return { stamps, goal, left: goal - stamps, ready: stamps >= goal, reward: settings.loyaltyReward?.trim() || 'um mimo', delivered: mine.length };
}

export function loyaltyMessage(firstName: string, card: LoyaltyCard): string {
  if (card.ready) return `Oi, ${firstName}! Seu cartão fidelidade está completo: você ganhou ${card.reward}. Quer marcar para usar?`;
  return `Oi, ${firstName}! Você já tem ${card.stamps} de ${card.goal} selos no cartão fidelidade. ${card.left === 1 ? 'Falta 1 visita' : `Faltam ${card.left} visitas`} para ganhar ${card.reward}.`;
}
