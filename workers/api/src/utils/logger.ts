import { nowUtcIso } from './timestamps';

type LogLevel = 'info' | 'warn' | 'error';

export interface LogPayload {
  readonly event: string;
  readonly requestId: string;
  readonly [key: string]: string | number | boolean | null | undefined;
}

function emit(level: LogLevel, payload: LogPayload): void {
  const record = {
    level,
    timestamp: nowUtcIso(),
    ...payload,
  };

  const serialized = JSON.stringify(record);

  if (level === 'error') {
    console.error(serialized);
  } else if (level === 'warn') {
    console.warn(serialized);
  } else {
    console.log(serialized);
  }
}

export function logInfo(payload: LogPayload): void {
  emit('info', payload);
}

export function logWarn(payload: LogPayload): void {
  emit('warn', payload);
}

export function logError(payload: LogPayload): void {
  emit('error', payload);
}
