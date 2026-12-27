#!/usr/bin/env -S bun
import type { Contract as End } from '../../snapshots/c992128273e3bf49e9e9ca845644399c35c5bb85c3103ad891f3fbbda274d29a/contract';
import endContract from '../../snapshots/c992128273e3bf49e9e9ca845644399c35c5bb85c3103ad891f3fbbda274d29a/contract.json' with { type: 'json' };
import {
  Migration,
  MigrationCLI,
  createCollection,
  createIndex,
} from '@prisma/orm-mongo/migration';

class M extends Migration<never, End> {
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      createCollection('accounts', {
        validator: {
          $jsonSchema: {
            additionalProperties: false,
            bsonType: 'object',
            properties: {
              _id: { bsonType: 'objectId' },
              active: { bsonType: 'bool' },
              epoch: { bsonType: 'int' },
              hash: { bsonType: 'string' },
              login: { bsonType: 'string' },
              role: { bsonType: 'string' },
              workspace: { bsonType: 'string' },
            },
            required: ['_id', 'active', 'epoch', 'hash', 'login', 'role', 'workspace'],
          },
        },
        validationLevel: 'strict',
        validationAction: 'error',
      }),
      createCollection('entries', {
        validator: {
          $jsonSchema: {
            additionalProperties: false,
            bsonType: 'object',
            properties: {
              _id: { bsonType: 'objectId' },
              created: { bsonType: 'date' },
              data: {
                bsonType: ['object', 'array', 'string', 'double', 'int', 'long', 'bool', 'null'],
              },
              key: { bsonType: 'string' },
              kind: { bsonType: 'string' },
              scope: { bsonType: 'string' },
            },
            required: ['_id', 'created', 'data', 'key', 'kind', 'scope'],
          },
        },
        validationLevel: 'strict',
        validationAction: 'error',
      }),
      createCollection('events', {
        validator: {
          $jsonSchema: {
            additionalProperties: false,
            bsonType: 'object',
            properties: {
              _id: { bsonType: 'objectId' },
              created: { bsonType: 'date' },
              data: {
                bsonType: ['object', 'array', 'string', 'double', 'int', 'long', 'bool', 'null'],
              },
              run: { bsonType: 'string' },
              scope: { bsonType: 'string' },
              seq: { bsonType: 'int' },
            },
            required: ['_id', 'created', 'data', 'run', 'scope', 'seq'],
          },
        },
        validationLevel: 'strict',
        validationAction: 'error',
      }),
      createCollection('probes', {
        validator: {
          $jsonSchema: {
            additionalProperties: false,
            bsonType: 'object',
            properties: {
              _id: { bsonType: 'objectId' },
              counter: { bsonType: 'long' },
              created: { bsonType: 'date' },
              key: { bsonType: 'string' },
              parts: {
                bsonType: ['object', 'array', 'string', 'double', 'int', 'long', 'bool', 'null'],
              },
            },
            required: ['_id', 'counter', 'created', 'key', 'parts'],
          },
        },
        validationLevel: 'strict',
        validationAction: 'error',
      }),
      createCollection('schedules', {
        validator: {
          $jsonSchema: {
            additionalProperties: false,
            bsonType: 'object',
            properties: {
              _id: { bsonType: 'objectId' },
              active: { bsonType: 'bool' },
              data: {
                bsonType: ['object', 'array', 'string', 'double', 'int', 'long', 'bool', 'null'],
              },
              due: { bsonType: 'date' },
              key: { bsonType: 'string' },
              scope: { bsonType: 'string' },
            },
            required: ['_id', 'active', 'data', 'due', 'key', 'scope'],
          },
        },
        validationLevel: 'strict',
        validationAction: 'error',
      }),
      createCollection('turns', {
        validator: {
          $jsonSchema: {
            additionalProperties: false,
            bsonType: 'object',
            properties: {
              _id: { bsonType: 'objectId' },
              chat: { bsonType: 'string' },
              config: {
                bsonType: ['object', 'array', 'string', 'double', 'int', 'long', 'bool', 'null'],
              },
              created: { bsonType: 'date' },
              input: { bsonType: 'string' },
              key: { bsonType: 'string' },
              output: { bsonType: 'string' },
              parent: { bsonType: 'string' },
              scope: { bsonType: 'string' },
              status: { bsonType: 'string' },
            },
            required: [
              '_id',
              'chat',
              'config',
              'created',
              'input',
              'key',
              'output',
              'parent',
              'scope',
              'status',
            ],
          },
        },
        validationLevel: 'strict',
        validationAction: 'error',
      }),
      createIndex('accounts', [{ direction: 1, field: 'login' }], {
        name: 'login_1',
        unique: true,
      }),
      createIndex(
        'entries',
        [
          { direction: 1, field: 'scope' },
          { direction: 1, field: 'kind' },
          { direction: 1, field: 'created' },
        ],
        { name: 'scope_1_kind_1_created_1' },
      ),
      createIndex(
        'entries',
        [
          { direction: 1, field: 'scope' },
          { direction: 1, field: 'kind' },
          { direction: 1, field: 'key' },
        ],
        { name: 'scope_1_kind_1_key_1', unique: true },
      ),
      createIndex(
        'events',
        [
          { direction: 1, field: 'scope' },
          { direction: 1, field: 'run' },
          { direction: 1, field: 'seq' },
        ],
        { name: 'scope_1_run_1_seq_1', unique: true },
      ),
      createIndex('probes', [{ direction: 1, field: 'key' }], { name: 'key_1', unique: true }),
      createIndex(
        'schedules',
        [
          { direction: 1, field: 'active' },
          { direction: 1, field: 'due' },
        ],
        { name: 'active_1_due_1' },
      ),
      createIndex(
        'schedules',
        [
          { direction: 1, field: 'scope' },
          { direction: 1, field: 'key' },
        ],
        { name: 'scope_1_key_1', unique: true },
      ),
      createIndex(
        'turns',
        [
          { direction: 1, field: 'scope' },
          { direction: 1, field: 'chat' },
          { direction: 1, field: 'created' },
        ],
        { name: 'scope_1_chat_1_created_1' },
      ),
      createIndex(
        'turns',
        [
          { direction: 1, field: 'scope' },
          { direction: 1, field: 'key' },
        ],
        { name: 'scope_1_key_1', unique: true },
      ),
    ];
  }
}

export default M;
MigrationCLI.run(import.meta.url, M);
