import { describe, expect, it } from 'vitest';

import { kmTravel, offersHome, type PublicPage } from './publicBooking';
import {
  addressKey,
  addressProblem,
  billableKm,
  EMPTY_ADDRESS,
  formatAddress,
  formatCep,
  formatKm,
  kmFeeCents,
  kmTravelMin,
  straightKm,
} from './travel';

const rule = { perKmCents: 150, minFeeCents: 1000, roundTrip: true, maxKm: 30 };

// Os números esperados são os mesmos que o banco devolve (0007_deslocamento_km.sql).
describe('deslocamento por km', () => {
  it('linha reta entre dois pontos', () => {
    // Praça da Sé → Vila Mariana, ~4,8 km
    expect(straightKm({ lat: -23.5505, lng: -46.6333 }, { lat: -23.5874, lng: -46.6576 })).toBeCloseTo(4.7926, 3);
  });

  it('km da taxa: rota de carro dentro do plausível, senão linha reta × 1,3', () => {
    expect(billableKm(5, 7.43)).toBe(7.4);
    expect(billableKm(5, null)).toBe(6.5);
    expect(billableKm(5, 50)).toBe(12.5); // rota exagerada: teto de 2,5×
    expect(billableKm(5, 3)).toBe(5); // menor que a linha reta não existe
  });

  it('taxa: ida e volta, para cima no real, com mínima', () => {
    expect(kmFeeCents(7.4, rule)).toBe(2300); // 14,8 km × 1,50 = 22,20 → 23
    expect(kmFeeCents(6.9, rule)).toBe(2100); // 20,70 → 21
    expect(kmFeeCents(1, rule)).toBe(1000); // mínima
    expect(kmFeeCents(10, { ...rule, roundTrip: false })).toBe(1500);
    expect(kmFeeCents(0.1, { ...rule, minFeeCents: 0, perKmCents: 300 })).toBe(100);
  });

  it('tempo de ida: 10 min + 2 por km, de 5 em 5', () => {
    expect(kmTravelMin(7.4)).toBe(25);
    expect(kmTravelMin(0.1)).toBe(15);
    expect(kmTravelMin(10)).toBe(30);
    expect(kmTravelMin(500)).toBe(240);
    expect(formatKm(7.43)).toBe('7,4 km');
    expect(formatKm(12)).toBe('12 km');
  });

  it('endereço completo da cliente', () => {
    const a = { cep: '01305000', street: 'Rua Augusta', number: '120', complement: 'ap 32', district: 'Consolação', city: 'São Paulo', uf: 'sp' };
    expect(addressProblem(EMPTY_ADDRESS)).toBe('Coloque o CEP com 8 números.');
    expect(addressProblem({ ...a, number: '' })).toMatch(/número/);
    expect(addressProblem(a)).toBeNull();
    expect(formatCep('01305000')).toBe('01305-000');
    expect(formatAddress(a)).toBe('Rua Augusta, 120 - ap 32, Consolação, São Paulo/SP, 01305-000');
    // complemento não muda a distância
    expect(addressKey({ ...a, complement: 'casa 2' })).toBe(addressKey(a));
    expect(addressKey({ ...a, number: '121' })).not.toBe(addressKey(a));
  });

  it('o link sabe quando oferece casa por km ou por região', () => {
    const base = { home_service: true, zones: [] } as unknown as PublicPage;
    const travel = { mode: 'km' as const, per_km_cents: 150, min_fee_cents: 0, round_trip: true, max_km: 30, base: { lat: -23.5, lng: -46.6 } };
    expect(offersHome(base)).toBe(false); // banco antigo, sem regiões
    expect(offersHome({ ...base, travel })).toBe(true);
    expect(kmTravel({ ...base, travel })?.per_km_cents).toBe(150);
    expect(offersHome({ ...base, travel: { ...travel, base: null } })).toBe(false); // sem ponto de saída
    expect(offersHome({ ...base, home_service: false, travel })).toBe(false);
  });
});
