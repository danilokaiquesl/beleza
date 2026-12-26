import { PRIVACY } from '@/domain/legal';
import { LegalPage } from '@/ui/Legal';

export default function Privacidade() {
  return <LegalPage doc={PRIVACY} other={{ label: 'Termos de Uso', href: '/termos' }} />;
}
