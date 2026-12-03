import { createHash } from 'node:crypto';
import descriptor from 'protobufjs/ext/descriptor/index.js';
import protobuf from 'protobufjs/minimal.js';
import { AtomicRuntimeError } from './loader.mjs';

const hash = (value) => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const own = (value, key) => Object.prototype.hasOwnProperty.call(value, key);

// Preserve every descriptor property (including unknown/custom option bytes).
// Only source locations and declarations outside a method's type closure are
// excluded. In particular, field kinds, labels, defaults, oneofs, map-entry
// options, enum numbers, presence, and RPC options remain part of the contract.
function canonical(value, omit = new Set()) {
  if (value == null || typeof value !== 'object') return value;
  if (value instanceof Uint8Array) return { bytes: Buffer.from(value).toString('base64') };
  if (Array.isArray(value)) return value.map((item) => canonical(item));
  const result = {};
  for (const key of Object.getOwnPropertyNames(value).sort()) {
    if (!omit.has(key)) result[key] = canonical(value[key]);
  }
  return result;
}

function invalid(message, cause) {
  throw new AtomicRuntimeError('ATOMIC_RUNTIME_CONTRACT', `Invalid Atomic protobuf descriptor: ${message}`, cause);
}

function fileContext(file) {
  return {
    syntax: file.syntax || 'proto2',
    edition: own(file, 'edition') ? file.edition : null,
    options: canonical(file.options ?? null),
    unknown: canonical(file.$unknowns ?? []),
  };
}

/** Produce the shared representation used by runtime matching and codegen. */
export function readContract(bytes) {
  let set;
  try {
    const reader = protobuf.Reader.create(bytes);
    reader.discardUnknown = false;
    set = descriptor.FileDescriptorSet.decode(reader);
  }
  catch (error) { invalid(error.message, error); }
  if (!set.file.length) invalid('the descriptor set contains no files');
  const types = Object.create(null);
  const methods = Object.create(null);
  const annotations = new Map();
  const extensionKey = (extendee, number) => `@${extendee}:${number}`;
  function addType(definition, scope, context, parents, kind, inheritedOptions = []) {
    if (!definition.name) invalid('a type has no name');
    const name = `${scope}.${definition.name}`;
    if (own(types, name)) invalid(`duplicate type ${name}`);
    types[name] = {
      kind, context, parents,
      descriptor: canonical(definition, new Set(['nestedType', 'enumType'])),
      references: kind === 'message' ? [...definition.field, ...definition.extension]
        .filter((field) => field.type === 10 || field.type === 11 || field.type === 14)
        .map((field) => field.typeName) : [],
    };
    annotations.set(types[name], [definition, ...inheritedOptions]);
    if (kind === 'message') {
      const inherited = [...parents, { options: canonical(definition.options ?? null), unknown: canonical(definition.$unknowns ?? []) }];
      const options = [...inheritedOptions, definition.options];
      for (const nested of definition.nestedType) addType(nested, name, context, inherited, 'message', options);
      for (const nested of definition.enumType) addType(nested, name, context, inherited, 'enum', options);
    }
  }
  for (const file of set.file) {
    const scope = file.package ? `.${file.package}` : '';
    const context = fileContext(file);
    for (const type of file.messageType) addType(type, scope, context, [], 'message', [file.options]);
    for (const type of file.enumType) addType(type, scope, context, [], 'enum', [file.options]);
    for (const service of file.service) {
      if (!service.name) invalid('a service has no name');
      for (const method of service.method) {
        const name = `/${scope.slice(1)}${scope ? '.' : ''}${service.name}/${method.name}`;
        if (!method.name || own(methods, name)) invalid(`missing or duplicate method ${name}`);
        methods[name] = {
          context,
          service: canonical(service, new Set(['method'])),
          descriptor: canonical(method),
          request: method.inputType,
          response: method.outputType,
          references: [],
        };
        annotations.set(methods[name], [method, service.options, file.options]);
      }
    }
  }
  function addExtensions(extensions, context) {
    for (const extension of extensions) {
      const target = types[extension.extendee];
      if (!target || target.kind !== 'message') invalid(`unresolved extension target ${extension.extendee}`);
      const key = extensionKey(extension.extendee, extension.number);
      if (own(types, key)) invalid(`duplicate extension ${key}`);
      types[key] = { kind: 'extension', context, parents: [], descriptor: canonical(extension),
        references: extension.type === 10 || extension.type === 11 || extension.type === 14 ? [extension.typeName] : [] };
      annotations.set(types[key], [extension]);
      (target.extensions ??= []).push({ context, descriptor: canonical(extension) });
      target.references.push(key);
    }
  }
  function nestedExtensions(messages, context) {
    for (const message of messages) {
      addExtensions(message.extension, context);
      nestedExtensions(message.nestedType, context);
    }
  }
  for (const file of set.file) {
    const context = fileContext(file);
    addExtensions(file.extension, context);
    nestedExtensions(file.messageType, context);
  }
  // Raw option values are not enough: unchanged bytes with a renumbered custom
  // ExecutionScope/CallerClass/RpcEffect enum would change RPC semantics. Pull
  // in only the option declarations actually present on this method/type, not
  // every extension or unrelated RPC in its source file.
  function optionReferences(value, references) {
    if (!value || typeof value !== 'object' || value instanceof Uint8Array) return;
    const optionType = value.$type?.fullName;
    if (optionType?.endsWith('Options')) {
      for (const bytes of value.$unknowns ?? []) {
        const key = extensionKey(optionType, protobuf.Reader.create(bytes).uint32() >>> 3);
        if (own(types, key)) references.add(key);
      }
    }
    for (const key of Object.getOwnPropertyNames(value)) {
      if (key !== '$unknowns' && key !== 'nestedType' && key !== 'enumType') optionReferences(value[key], references);
    }
  }
  for (const [node, values] of annotations) {
    const references = new Set(node.references);
    for (const value of values) optionReferences(value, references);
    node.references = [...references];
  }
  return { formatVersion: 1, types, methods };
}

/** Cache individual node hashes and successful method closures, never native calls. */
export class ContractIndex {
  #data;
  #nodes = new Map();
  #methods = new Map();
  constructor(data) {
    if (data?.formatVersion !== 1 || !data.types || !data.methods) invalid('unsupported consumer contract format');
    this.#data = data;
  }
  typeClosure(name) {
    const visited = new Set();
    const visit = (typeName) => {
      if (visited.has(typeName)) return;
      const type = this.#data.types[typeName];
      if (!type) invalid(`unresolved type ${typeName}`);
      visited.add(typeName);
      if (!this.#nodes.has(typeName)) this.#nodes.set(typeName, hash(type));
      for (const reference of type.references) visit(reference);
    };
    visit(name);
    return [...visited].sort().map((typeName) => [typeName, this.#nodes.get(typeName)]);
  }
  method(name) {
    if (this.#methods.has(name)) return this.#methods.get(name);
    const method = this.#data.methods[name];
    if (!method) return undefined;
    // Resolve both closures even for a mismatched signature: malformed schemas
    // are runtime errors, not an optional feature being absent.
    const request = this.typeClosure(method.request);
    const response = this.typeClosure(method.response);
    const annotations = [...new Map(method.references.flatMap((reference) => this.typeClosure(reference)))].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0);
    const value = { fingerprint: hash([method, request, response, annotations]),
      unary: !method.descriptor.clientStreaming && !method.descriptor.serverStreaming };
    this.#methods.set(name, value);
    return value;
  }
}

/** Compile expected method closures once at build time, not on client startup. */
export function methodContracts(data) {
  const index = new ContractIndex(data);
  return Object.fromEntries(Object.keys(data.methods).sort().map((name) => [name, index.method(name)]));
}
