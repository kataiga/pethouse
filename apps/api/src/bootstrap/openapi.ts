import { INestApplication } from '@nestjs/common';
import {
  DocumentBuilder, OpenAPIObject, SwaggerModule,
} from '@nestjs/swagger';
import { ErrorResponseDto } from '@common/dto/error-response.dto';

/** Served outside the global prefix: `/docs` for the UI, `/docs-json` for the raw spec. */
export const OPENAPI_PATH = 'docs';

export const API_VERSION = '0.0.1';

export function buildOpenApiDocument (app: INestApplication): OpenAPIObject {
  const config = new DocumentBuilder()
    .setTitle('Pethouse API')
    .setDescription('Aquarium, terrarium and paludarium tracker with collaborative maintenance routines.')
    .setVersion(API_VERSION)
    .addBearerAuth()
    .build();

  // The error shape is produced by the global filter for every route, so it is always part of
  // the contract even when no endpoint declares it explicitly.
  return SwaggerModule.createDocument(app, config, { extraModels: [ErrorResponseDto] });
}

const SCHEMA_REF = '#/components/schemas/';

/**
 * The `$ref`s that point at no schema, with where they are. A decorator Swagger cannot resolve
 * (`type: () => [Dto]` on a response, for instance) yields `#/components/schemas/`: valid JSON, an
 * untyped response in the generated client. The dump refuses to write such a spec.
 */
export function danglingRefs (document: OpenAPIObject): string[] {
  const schemas = new Set(Object.keys(document.components?.schemas ?? {}));
  const found: string[] = [];
  const visit = (node: unknown, path: string): void => {
    if (Array.isArray(node)) {
      node.forEach((item, index) => visit(item, `${path}/${index}`));
    } else if (typeof node === 'object' && node !== null) {
      for (const [key, value] of Object.entries(node)) {
        if (key === '$ref' && typeof value === 'string' && value.startsWith(SCHEMA_REF)
          && !schemas.has(value.slice(SCHEMA_REF.length))) {
          found.push(`${path} → ${value}`);
        } else {
          visit(value, `${path}/${key}`);
        }
      }
    }
  };
  visit(document, '');

  return found;
}

export function setupOpenApi (app: INestApplication): void {
  SwaggerModule.setup(OPENAPI_PATH, app, () => buildOpenApiDocument(app));
}
