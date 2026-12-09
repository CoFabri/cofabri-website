// src/lib/developer-portal/openapi-types.ts
//
// Loose types for the subset of OpenAPI 3.1 a linked app's /openapi.json is
// expected to contain. Deliberately permissive (most fields optional) --
// this renders whatever a real spec actually has rather than assuming every
// app's generator fills in every field the same way.

export interface OpenApiSchema {
  type?: string;
  format?: string;
  description?: string;
  enum?: (string | number | boolean)[];
  const?: string | number | boolean;
  default?: unknown;
  nullable?: boolean;
  required?: string[];
  properties?: Record<string, OpenApiSchema>;
  items?: OpenApiSchema;
  $ref?: string;
}

export interface OpenApiParameter {
  /** A reference such as `#/components/parameters/Org`; resolved by flattenEndpoints, never present on a rendered parameter. */
  $ref?: string;
  name: string;
  in: string;
  required?: boolean;
  description?: string;
  schema?: OpenApiSchema;
}

export interface OpenApiOperation {
  summary?: string;
  description?: string;
  tags?: string[];
  operationId?: string;
  parameters?: OpenApiParameter[];
  requestBody?: {
    description?: string;
    required?: boolean;
    content?: Record<string, { schema?: OpenApiSchema }>;
  };
  responses?: Record<string, { description?: string; content?: Record<string, { schema?: OpenApiSchema }> }>;
}

export interface OpenApiDocument {
  openapi: string;
  info: { title: string; version: string; description?: string };
  servers?: { url: string; description?: string }[];
  tags?: { name: string; description?: string }[];
  components?: {
    securitySchemes?: Record<string, { type: string; scheme?: string; in?: string; name?: string; description?: string }>;
    schemas?: Record<string, OpenApiSchema>;
    parameters?: Record<string, OpenApiParameter>;
  };
  paths: Record<string, Record<string, OpenApiOperation>>;
}

export interface SpecEndpoint {
  method: string;
  path: string;
  operation: OpenApiOperation;
}

const HTTP_METHODS = new Set(['get', 'put', 'post', 'delete', 'options', 'head', 'patch', 'trace']);

/** Looks up a `#/components/parameters/<Name>` reference. A parameter that is already inline is returned as it is. */
function resolveParameter(spec: OpenApiDocument, param: OpenApiParameter): OpenApiParameter | null {
  const ref = param.$ref;
  if (!ref) return param;
  const match = /^#\/components\/parameters\/(.+)$/.exec(ref);
  const target = match ? spec.components?.parameters?.[match[1]] : undefined;
  return target ?? null;
}

/**
 * Flattens spec.paths into a list, sorted by tag then path -- the shape every render component actually wants to iterate.
 * Parameters written as `$ref` (and ones declared once for a whole path) are resolved so the page shows real names.
 */
export function flattenEndpoints(spec: OpenApiDocument): SpecEndpoint[] {
  const out: SpecEndpoint[] = [];
  for (const [path, methods] of Object.entries(spec.paths || {})) {
    // A path item may also carry a `parameters` array shared by all of its methods, which the type above does not model.
    const item = methods as Record<string, unknown>;
    const pathLevel = Array.isArray(item.parameters) ? (item.parameters as OpenApiParameter[]) : [];
    for (const [method, value] of Object.entries(item)) {
      if (!HTTP_METHODS.has(method.toLowerCase()) || Array.isArray(value)) continue;
      const operation = value as OpenApiOperation;
      const merged = [...pathLevel, ...(operation.parameters ?? [])]
        .map((p) => resolveParameter(spec, p))
        .filter((p): p is OpenApiParameter => p !== null);
      const seen = new Set<string>();
      const parameters = merged.filter((p) => {
        const key = `${p.in}:${p.name}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
      out.push({ method, path, operation: parameters.length > 0 ? { ...operation, parameters } : operation });
    }
  }
  return out;
}

export function groupByTag(endpoints: SpecEndpoint[]): { tag: string; endpoints: SpecEndpoint[] }[] {
  const order: string[] = [];
  const byTag = new Map<string, SpecEndpoint[]>();
  for (const e of endpoints) {
    const tag = e.operation.tags?.[0] || 'Other';
    if (!byTag.has(tag)) {
      byTag.set(tag, []);
      order.push(tag);
    }
    byTag.get(tag)!.push(e);
  }
  return order.map((tag) => ({ tag, endpoints: byTag.get(tag)! }));
}
