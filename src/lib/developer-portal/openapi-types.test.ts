import { describe, expect, it } from 'vitest';
import { flattenEndpoints, type OpenApiDocument } from './openapi-types';

const spec = {
  openapi: '3.1.0',
  info: { title: 'T', version: '1' },
  components: {
    parameters: {
      Org: { name: 'org', in: 'path', required: true, description: 'Workspace' },
    },
  },
  paths: {
    '/{org}/me': {
      get: { parameters: [{ $ref: '#/components/parameters/Org' }, { name: 'limit', in: 'query' }] },
    },
    '/{org}/tasks': {
      parameters: [{ $ref: '#/components/parameters/Org' }],
      get: { summary: 'List' },
      post: { parameters: [{ $ref: '#/components/parameters/Missing' }] },
    },
  },
} as unknown as OpenApiDocument;

describe('flattenEndpoints', () => {
  it('resolves parameter references so each parameter has a name', () => {
    const me = flattenEndpoints(spec).find((e) => e.path === '/{org}/me')!;
    expect(me.operation.parameters?.map((p) => p.name)).toEqual(['org', 'limit']);
  });

  it('applies path-level parameters and never lists them as an endpoint', () => {
    const endpoints = flattenEndpoints(spec);
    expect(endpoints.map((e) => `${e.method} ${e.path}`)).toEqual(['get /{org}/me', 'get /{org}/tasks', 'post /{org}/tasks']);
    expect(endpoints.find((e) => e.method === 'get' && e.path === '/{org}/tasks')!.operation.parameters?.[0].name).toBe('org');
  });

  it('drops a reference it cannot resolve instead of showing a nameless row', () => {
    const post = flattenEndpoints(spec).find((e) => e.method === 'post')!;
    expect(post.operation.parameters?.map((p) => p.name)).toEqual(['org']);
  });
});
