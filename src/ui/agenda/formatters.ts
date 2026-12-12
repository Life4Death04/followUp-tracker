const DAY_MS = 86_400_000;

function capitalize(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function calendarIndex(value: number): number {
  const date = new Date(value);
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / DAY_MS;
}

export function localDateKey(value: number): string {
  const date = new Date(value);
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}

export function formatAgendaDate(value: number): string {
  return capitalize(new Intl.DateTimeFormat('es-ES', { weekday: 'long', day: 'numeric', month: 'long' }).format(value));
}

export function formatTime(value: number): string {
  return new Intl.DateTimeFormat('es-ES', { hour: '2-digit', minute: '2-digit', hour12: false }).format(value);
}

export function formatSchedule(value: number): string {
  const date = new Intl.DateTimeFormat('es-ES', { weekday: 'short', day: 'numeric', month: 'short' }).format(value).replace(/[.,]/g, '');
  return `${date} · ${formatTime(value)}`;
}

export function formatOverdue(value: number, now: number): string {
  const days = calendarIndex(now) - calendarIndex(value);
  return days === 1 ? 'Ayer' : `Hace ${days} días`;
}

export function formatRelativeToday(value: number, now: number): string {
  const minutes = Math.max(0, Math.round((value - now) / 60_000));
  if (minutes < 1) return 'Ahora';
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  if (hours === 0) return `En ${remainder} min`;
  return `En ${hours} h${remainder ? ` ${remainder} min` : ''}`;
}

export function isTomorrow(value: number, now: number): boolean {
  return calendarIndex(value) - calendarIndex(now) === 1;
}

export function formatUpcomingGroup(value: number, now: number): string {
  if (isTomorrow(value, now)) {
    const short = new Intl.DateTimeFormat('es-ES', { weekday: 'short', day: 'numeric', month: 'short' }).format(value).replace(/[.,]/g, '');
    return `Mañana · ${short}`;
  }
  return capitalize(new Intl.DateTimeFormat('es-ES', { weekday: 'long', day: 'numeric', month: 'short' }).format(value).replace(/[.,]/g, ''));
}
