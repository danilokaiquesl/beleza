import type { Href } from 'expo-router';

import type { IconName } from './svgData';

export type TabName = 'index' | 'agenda' | 'clientes' | 'financeiro' | 'criar';

/** As cinco abas, na ordem do menu. */
export const TABS: { name: TabName; title: string; icon: IconName; href: Href }[] = [
  { name: 'index', title: 'Hoje', icon: 'home', href: '/' },
  { name: 'agenda', title: 'Agenda', icon: 'cal', href: '/agenda' },
  { name: 'clientes', title: 'Clientes', icon: 'users', href: '/clientes' },
  { name: 'financeiro', title: 'Financeiro', icon: 'wallet', href: '/financeiro' },
  { name: 'criar', title: 'Criar', icon: 'spark', href: '/criar' },
];

const PARENT: Record<string, TabName> = {
  atendimento: 'agenda',
  'novo-horario': 'agenda',
  'ja-atendi': 'agenda',
  pedido: 'agenda',
  acertar: 'agenda',
  'nao-veio': 'agenda',
  cliente: 'clientes',
  lancamento: 'financeiro',
  custos: 'financeiro',
  relatorio: 'financeiro',
  criar: 'criar',
};

/** Aba a que uma tela interna pertence, ou null (Ajustes e o que sai dele). */
export function parentTab(pathname: string): TabName | null {
  return PARENT[pathname.split('/')[1] ?? ''] ?? null;
}
