import type { OpenAPIObject } from '@nestjs/swagger';
import type { MediaTypeObject } from '@nestjs/swagger/dist/interfaces/open-api-spec.interface';
import { danglingRefs } from './openapi';

describe('danglingRefs', () => {
  const document = (response: MediaTypeObject): OpenAPIObject => ({
    openapi: '3.0.0',
    info: {
      title: 'Test',
      version: '1',
    },
    paths: {
      '/things': {
        get: {
          responses: {
            200: {
              description: '',
              content: { 'application/json': response },
            },
          },
        },
      },
    },
    components: { schemas: { ThingDto: { type: 'object' } } },
  });

  it('accepts references to declared schemas, arrays included', () => {
    expect(danglingRefs(document({ schema: { $ref: '#/components/schemas/ThingDto' } }))).toEqual([]);
    expect(danglingRefs(document({
      schema: {
        type: 'array',
        items: { $ref: '#/components/schemas/ThingDto' },
      },
    }))).toEqual([]);
  });

  it('reports an empty or unknown reference with its location', () => {
    expect(danglingRefs(document({ schema: { $ref: '#/components/schemas/' } }))).toEqual([
      '/paths//things/get/responses/200/content/application/json/schema → #/components/schemas/',
    ]);
    expect(danglingRefs(document({ schema: { $ref: '#/components/schemas/Missing' } }))).toHaveLength(1);
  });
});
