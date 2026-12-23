import { confirmAction } from './confirm';

// Telas abertas que podem ter algo preenchido sem salvar. O menu lateral do
// computador fica fora das telas, então pergunta aqui antes de sair delas.

const checks = new Set<() => boolean>();

export function watchUnsaved(check: () => boolean): () => void {
  checks.add(check);
  return () => {
    checks.delete(check);
  };
}

/** Sai direto ou, se há algo sem salvar, pergunta antes. */
export function leaveSafely(leave: () => void, unsaved = [...checks].some((c) => c())) {
  if (unsaved) confirmAction('Sair sem salvar?', 'O que você preencheu nesta tela será perdido.', 'Sair', leave);
  else leave();
}
