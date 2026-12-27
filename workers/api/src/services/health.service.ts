import { getRuntimeConfig } from '../config/env';
import { checkDatabaseConnectivity } from '../repositories/health.repository';
import type { DatabaseHealthData, HealthStatusData } from '../types/api';
import type { Env } from '../types/env';
import { HttpError } from '../utils/http-error';
import { nowUtcIso } from '../utils/timestamps';

export function getHealthStatus(env: Env): HealthStatusData {
  const { environment, apiVersion } = getRuntimeConfig(env);

  return {
    status: 'ok',
    environment,
    version: apiVersion,
    timestamp: nowUtcIso(),
  };
}

export async function getDatabaseHealthStatus(
  env: Env,
): Promise<DatabaseHealthData> {
  const { environment, apiVersion } = getRuntimeConfig(env);

  let connected: boolean;
  try {
    connected = await checkDatabaseConnectivity(env.DB);
  } catch (error) {
    throw HttpError.serviceUnavailable(
      'Database connectivity check failed.',
      error,
    );
  }

  if (!connected) {
    throw HttpError.serviceUnavailable('Database connectivity check failed.');
  }

  return {
    status: 'ok',
    database: 'connected',
    environment,
    version: apiVersion,
    timestamp: nowUtcIso(),
  };
}
