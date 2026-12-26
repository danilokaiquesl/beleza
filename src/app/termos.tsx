import { TERMS } from '@/domain/legal';
import { LegalPage } from '@/ui/Legal';

export default function Termos() {
  return <LegalPage doc={TERMS} other={{ label: 'Política de Privacidade', href: '/privacidade' }} />;
}
