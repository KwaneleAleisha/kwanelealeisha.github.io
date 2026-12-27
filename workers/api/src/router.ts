import type { RequestContext } from './types/api';
import { HttpError } from './utils/http-error';

export type RouteHandler = (
  context: RequestContext,
) => Response | Promise<Response>;

interface CompiledRoute {
  readonly method: string;
  readonly segments: readonly string[];
  readonly handler: RouteHandler;
}

export interface RouteMatch {
  readonly handler: RouteHandler;
  readonly params: Readonly<Record<string, string>>;
}

function splitPath(pathname: string): readonly string[] {
  if (pathname === '/') {
    return [];
  }

  const trimmed = pathname.endsWith('/') ? pathname.slice(0, -1) : pathname;
  return trimmed.split('/').filter((segment) => segment.length > 0);
}

function matchSegments(
  pattern: readonly string[],
  actual: readonly string[],
): Readonly<Record<string, string>> | null {
  if (pattern.length !== actual.length) {
    return null;
  }

  const params: Record<string, string> = {};

  for (let index = 0; index < pattern.length; index += 1) {
    const patternSegment = pattern[index];
    const actualSegment = actual[index];

    if (patternSegment === undefined || actualSegment === undefined) {
      return null;
    }

    if (patternSegment.startsWith(':')) {
      const paramName = patternSegment.slice(1);
      if (paramName.length === 0) {
        return null;
      }

      try {
        params[paramName] = decodeURIComponent(actualSegment);
      } catch {
        throw HttpError.badRequest('Invalid URL parameter encoding.');
      }
      continue;
    }

    if (patternSegment !== actualSegment) {
      return null;
    }
  }

  return params;
}

export class Router {
  private readonly routes: CompiledRoute[] = [];

  public register(method: string, path: string, handler: RouteHandler): this {
    this.routes.push({
      method: method.toUpperCase(),
      segments: splitPath(path),
      handler,
    });
    return this;
  }

  public get(path: string, handler: RouteHandler): this {
    return this.register('GET', path, handler);
  }

  public post(path: string, handler: RouteHandler): this {
    return this.register('POST', path, handler);
  }

  public patch(path: string, handler: RouteHandler): this {
    return this.register('PATCH', path, handler);
  }

  public delete(path: string, handler: RouteHandler): this {
    return this.register('DELETE', path, handler);
  }

  public match(method: string, pathname: string): RouteMatch {
    const normalizedMethod = method.toUpperCase();
    const requestSegments = splitPath(pathname);
    const allowedMethods = new Set<string>();

    for (const route of this.routes) {
      const params = matchSegments(route.segments, requestSegments);
      if (params === null) {
        continue;
      }

      if (route.method === normalizedMethod) {
        return { handler: route.handler, params };
      }

      allowedMethods.add(route.method);
    }

    if (allowedMethods.size > 0) {
      allowedMethods.add('OPTIONS');
      throw HttpError.methodNotAllowed([...allowedMethods].sort());
    }

    throw HttpError.notFound('The requested route was not found.');
  }
}
