/** Sem acento e em minúsculas, para comparar e buscar de qualquer jeito. */
export const plain = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
