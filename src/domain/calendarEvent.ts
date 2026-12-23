import { addDays } from './dates';
import type { ISODate } from './types';

// O horário da cliente na agenda do celular dela. A hora vai "de parede", com o
// fuso do espaço, para não mudar se o celular estiver em outro lugar.

export interface ClientEvent {
  id: string;
  title: string;
  date: ISODate;
  startMin: number;
  durationMin: number;
  timezone: string;
  location?: string;
  details?: string;
}

function stamp(date: ISODate, min: number): string {
  const day = addDays(date, Math.floor(min / 1440)).replace(/-/g, '');
  const m = ((min % 1440) + 1440) % 1440;
  return `${day}T${String(Math.floor(m / 60)).padStart(2, '0')}${String(m % 60).padStart(2, '0')}00`;
}

export function googleEventUrl(e: ClientEvent): string {
  const q = new URLSearchParams({
    action: 'TEMPLATE',
    text: e.title,
    dates: `${stamp(e.date, e.startMin)}/${stamp(e.date, e.startMin + e.durationMin)}`,
    ctz: e.timezone,
  });
  if (e.location) q.set('location', e.location);
  if (e.details) q.set('details', e.details);
  return `https://calendar.google.com/calendar/render?${q}`;
}

const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([,;])/g, '\\$1');

/** Arquivo .ics de um evento só, para a agenda do iPhone e outras. */
export function eventIcs(e: ClientEvent, now = new Date()): string {
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Me Mimei//Horario//PT-BR',
    'BEGIN:VEVENT',
    `UID:${e.id}@mimo-cliente`,
    `DTSTAMP:${now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')}`,
    `DTSTART:${stamp(e.date, e.startMin)}`,
    `DTEND:${stamp(e.date, e.startMin + e.durationMin)}`,
    `SUMMARY:${esc(e.title)}`,
    ...(e.location ? [`LOCATION:${esc(e.location)}`] : []),
    ...(e.details ? [`DESCRIPTION:${esc(e.details)}`] : []),
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    'DESCRIPTION:Lembrete',
    'TRIGGER:-PT2H',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ].join('\r\n');
}

export function directionsUrl(address: string): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(address)}`;
}
