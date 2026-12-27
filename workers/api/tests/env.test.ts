
import { env } from 'cloudflare:workers';
import { describe, expect, it } from 'vitest';
import type { Env } from '../src/types/env';
import {
    getAuthConfig,
    getRuntimeConfig,
    parseAllowedOrigins,
    parseAdminGithubUserIds,
} from '../src/config/env';

describe('Authentication environment configuration', () => {
    describe('parseAdminGithubUserIds', () => {
        it('parses valid numeric GitHub user IDs', () => {
            expect(
                parseAdminGithubUserIds('202992844,110722193'),
            ).toEqual(['202992844', '110722193']);
        });

        it('trims whitespace around administrator IDs', () => {
            expect(
                parseAdminGithubUserIds(' 202992844, 110722193 '),
            ).toEqual(['202992844', '110722193']);
        });

        it('removes duplicate administrator IDs', () => {
            expect(
                parseAdminGithubUserIds(
                    '202992844,110722193,202992844',
                ),
            ).toEqual(['202992844', '110722193']);
        });

        it('rejects missing administrator IDs', () => {
            expect(() => parseAdminGithubUserIds(undefined)).toThrow(
                'ADMIN_GITHUB_USER_IDS is required.',
            );
        });

        it('rejects an empty administrator allowlist', () => {
            expect(() => parseAdminGithubUserIds('   ')).toThrow(
                'ADMIN_GITHUB_USER_IDS is required.',
            );
        });

        it('rejects non-numeric administrator IDs', () => {
            expect(() =>
                parseAdminGithubUserIds('202992844,KatisoNtseare'),
            ).toThrow(
                'ADMIN_GITHUB_USER_IDS must contain valid positive numeric GitHub user IDs.',
            );
        });

        it('rejects zero and negative administrator IDs', () => {
            expect(() =>
                parseAdminGithubUserIds('0,-110722193'),
            ).toThrow(
                'ADMIN_GITHUB_USER_IDS must contain valid positive numeric GitHub user IDs.',
            );
        });

        it('rejects empty entries in the administrator allowlist', () => {
            expect(() =>
                parseAdminGithubUserIds('202992844,,110722193'),
            ).toThrow(
                'ADMIN_GITHUB_USER_IDS must contain valid positive numeric GitHub user IDs.',
            );
        });
    });

    describe('getAuthConfig', () => {
        const validEnv: Env = {
            DB: env.DB,
            ENVIRONMENT: 'development',
            API_VERSION: 'v1',
            FRONTEND_ORIGIN: 'http://localhost:3000',
            ALLOWED_ORIGINS: 'http://127.0.0.1:3000',
            GITHUB_CLIENT_ID: 'test-client-id',
            GITHUB_CLIENT_SECRET: 'test-client-secret',
            GITHUB_OAUTH_CALLBACK_URL: 'https://api.example.test/api/v1/auth/github/callback',
            SESSION_SECRET: 'a'.repeat(64),
            ADMIN_GITHUB_USER_IDS: '202992844,110722193',
        };

        it('returns valid authentication configuration', () => {
            expect(getAuthConfig(validEnv)).toEqual({
                githubClientId: 'test-client-id',
                githubClientSecret: 'test-client-secret',
                githubOAuthCallbackUrl: 'https://api.example.test/api/v1/auth/github/callback',
                sessionSecret: 'a'.repeat(64),
                adminGithubUserIds: ['202992844', '110722193'],
            });
        });

        it('trims whitespace from authentication secrets and client ID', () => {
            const testEnv: Env = {
                ...validEnv,
                GITHUB_CLIENT_ID: ' test-client-id ',
                GITHUB_CLIENT_SECRET: ' test-client-secret ',
                SESSION_SECRET: ` ${'a'.repeat(64)} `,
            };

            expect(getAuthConfig(testEnv)).toMatchObject({
                githubClientId: 'test-client-id',
                githubClientSecret: 'test-client-secret',
                githubOAuthCallbackUrl: 'https://api.example.test/api/v1/auth/github/callback',
                sessionSecret: 'a'.repeat(64),
            });
        });

        it('rejects a missing GitHub Client ID', () => {
            const { GITHUB_CLIENT_ID: _omitted, ...testEnv } = validEnv;

            expect(() => getAuthConfig(testEnv)).toThrow(
                'GITHUB_CLIENT_ID is required.',
            );
        });

        it('rejects a missing GitHub Client Secret', () => {
            const { GITHUB_CLIENT_SECRET: _omitted, ...testEnv } = validEnv;

            expect(() => getAuthConfig(testEnv)).toThrow(
                'GITHUB_CLIENT_SECRET is required.',
            );
        });

        it('rejects a missing OAuth callback URL', () => {
            const { GITHUB_OAUTH_CALLBACK_URL: _omitted, ...testEnv } = validEnv;

            expect(() => getAuthConfig(testEnv)).toThrow(
                'GITHUB_OAUTH_CALLBACK_URL is required.',
            );
        });

        it('rejects an invalid OAuth callback URL', () => {
            expect(() => getAuthConfig({
                ...validEnv,
                GITHUB_OAUTH_CALLBACK_URL: 'not-a-url',
            })).toThrow('GITHUB_OAUTH_CALLBACK_URL must be a valid URL.');
        });

        it('rejects a missing session secret', () => {
            const { SESSION_SECRET: _omitted, ...testEnv } = validEnv;

            expect(() => getAuthConfig(testEnv)).toThrow(
                'SESSION_SECRET must contain at least 32 characters.',
            );
        });

        it('rejects a session secret shorter than 32 characters', () => {
            const testEnv: Env = {
                ...validEnv,
                SESSION_SECRET: 'short-secret',
            };

            expect(() => getAuthConfig(testEnv)).toThrow(
                'SESSION_SECRET must contain at least 32 characters.',
            );
        });

        it('rejects missing administrator IDs', () => {
            const { ADMIN_GITHUB_USER_IDS: _omitted, ...testEnv } = validEnv;

            expect(() => getAuthConfig(testEnv)).toThrow(
                'ADMIN_GITHUB_USER_IDS is required.',
            );
        });
    });

    describe('production environment and origins', () => {
        const productionEnv: Env = {
            DB: env.DB,
            ENVIRONMENT: 'production',
            API_VERSION: 'v1',
            FRONTEND_ORIGIN: 'https://kwanelealeisha.github.io',
            ALLOWED_ORIGINS: 'https://untrusted.example',
        };

        it('allows only the validated production frontend origin', () => {
            expect(parseAllowedOrigins(productionEnv)).toEqual([
                'https://kwanelealeisha.github.io',
            ]);
        });

        it('rejects an invalid production frontend origin', () => {
            expect(() =>
                parseAllowedOrigins({
                    ...productionEnv,
                    FRONTEND_ORIGIN: 'http://kwanelealeisha.github.io',
                }),
            ).toThrow(
                'FRONTEND_ORIGIN must be an exact HTTPS origin in production.',
            );
        });

        it('rejects an HTTP callback URL in production', () => {
            expect(() => getAuthConfig({
                ...productionEnv,
                GITHUB_CLIENT_ID: 'id',
                GITHUB_CLIENT_SECRET: 'secret',
                SESSION_SECRET: 'a'.repeat(64),
                ADMIN_GITHUB_USER_IDS: '202992844',
                GITHUB_OAUTH_CALLBACK_URL: 'http://api.example.test/api/v1/auth/github/callback',
            })).toThrow('GITHUB_OAUTH_CALLBACK_URL must use HTTPS in production.');
        });

        it('rejects a missing production OAuth callback URL', () => {
            expect(() => getAuthConfig({
                ...productionEnv,
                GITHUB_CLIENT_ID: 'id',
                GITHUB_CLIENT_SECRET: 'secret',
                SESSION_SECRET: 'a'.repeat(64),
                ADMIN_GITHUB_USER_IDS: '202992844',
            })).toThrow('GITHUB_OAUTH_CALLBACK_URL is required.');
        });

        it('fails closed when ENVIRONMENT is missing', () => {
            const { ENVIRONMENT: _environment, ...missingEnvironment } = productionEnv;
            expect(() => getRuntimeConfig(missingEnvironment as Env)).toThrow(
                'ENVIRONMENT must be one of: development, test, production.',
            );
        });

        it('fails closed when ENVIRONMENT is invalid', () => {
            expect(() =>
                getRuntimeConfig({
                    ...productionEnv,
                    ENVIRONMENT: 'staging',
                }),
            ).toThrow(
                'ENVIRONMENT must be one of: development, test, production.',
            );
        });
    });
});
