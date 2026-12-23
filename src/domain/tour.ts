// Tour do primeiro acesso: uma parada por função principal, na ordem do menu.
// Vem depois dos primeiros passos, então não pergunta nada; só mostra onde fica.

export type TourTarget = 'index' | 'agenda' | 'clientes' | 'financeiro' | 'criar' | 'add' | 'avatar';

export interface TourStop {
  /** o que fica em destaque na tela */
  target: TourTarget;
  /** aba que aparece atrás */
  route: '/' | '/agenda' | '/clientes' | '/financeiro' | '/criar';
  title: string;
  text: string;
}

export const TOUR: TourStop[] = [
  { target: 'index', route: '/', title: 'Seu dia começa aqui', text: 'Em Hoje você vê a próxima cliente, quanto falta receber e quem vale a pena chamar de volta.' },
  { target: 'agenda', route: '/agenda', title: 'Sua agenda', text: 'Veja por dia ou por semana. Toque num atendimento para avisar a cliente, marcar que ela chegou e receber.' },
  { target: 'add', route: '/agenda', title: 'Tudo se registra no +', text: 'Marque um horário, anote quem você atendeu sem marcar ou lance um gasto. Ele aparece em todas as abas.' },
  { target: 'clientes', route: '/clientes', title: 'Cada cliente tem uma ficha', text: 'Com o histórico, quanto ela já gastou e de quanto em quanto tempo volta. Em Importar, você traz quem já está nos seus contatos.' },
  { target: 'financeiro', route: '/financeiro', title: 'O dinheiro do mês', text: 'O que entrou, o que saiu e o seu lucro. O que você recebe nos atendimentos entra aqui sozinho.' },
  { target: 'criar', route: '/criar', title: 'Stories prontos', text: 'Horários livres, tabela de preços e antes e depois, já com os seus dados. É só postar.' },
  { target: 'avatar', route: '/', title: 'Seu link e seus ajustes', text: 'Toque na sua inicial para achar o link em que a cliente marca sozinha, seus serviços, horários e mensagens. O tour também fica lá.' },
];

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

const EDGE = 16; // distância da borda da tela
const GAP = 14; // distância do destaque
const CARD_W = 400;

export interface CardPlace {
  left: number;
  width: number;
  maxHeight: number;
  top?: number;
  bottom?: number;
}

/** No computador, o destaque está no menu lateral: o cartão fica à direita dele. */
export function placeCardBeside(target: Rect, screen: { width: number; height: number }): CardPlace {
  const left = target.x + target.width + GAP;
  const width = Math.min(CARD_W, screen.width - left - EDGE);
  // no meio da tela para baixo, o cartão cresce para cima
  return target.y > screen.height / 2
    ? { left, width, maxHeight: target.y + target.height - EDGE, bottom: screen.height - target.y - target.height }
    : { left, width, maxHeight: screen.height - target.y - EDGE, top: target.y };
}

/** Põe o cartão do lado do destaque com mais espaço, sem sair da tela. */
export function placeCard(target: Rect, screen: { width: number; height: number }): CardPlace {
  const width = Math.min(CARD_W, screen.width - EDGE * 2);
  const center = target.x + target.width / 2;
  const left = Math.max(EDGE, Math.min(center - width / 2, screen.width - EDGE - width));
  const above = target.y;
  const below = screen.height - (target.y + target.height);
  return above > below
    ? { left, width, maxHeight: above - GAP - EDGE, bottom: screen.height - target.y + GAP }
    : { left, width, maxHeight: below - GAP - EDGE, top: target.y + target.height + GAP };
}
