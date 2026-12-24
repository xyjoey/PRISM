import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { before, describe, test } from 'node:test';
import ts from 'typescript';
import { z } from 'zod';
import { textCommands } from '../../engine/schema/bibtex.ts';
import { aboutSchema, blogPageSchema, cardPageSchema, collaboratorsSchema, configSchema, entrySchema, entryTypes, fieldMeta, itemsSchema, newsSchema, pageSchemas, postSchema, publicationPageSchema, unwrap } from '../../engine/schema/index.ts';
import { getRuntimeI18nConfig } from '../../engine/site/lib/i18n/config.ts';
import { getThemeSettings } from '../../engine/site/lib/theme/settings.ts';
import { socialPresets } from '../../engine/site/lib/socialLinks.ts';

// Reads the source code with the TypeScript compiler, so that no component can use a content field that the schema,
// and with it the check and the forms, does not know.
const root = path.resolve(import.meta.dirname, '../..');

const objectIn = (schema: unknown): z.ZodObject | undefined => {
  const inner = unwrap(schema as z.ZodType);
  if (inner instanceof z.ZodArray) return objectIn(inner.element);
  return inner instanceof z.ZodObject ? inner : undefined;
};

const pages = Object.values(pageSchemas);
const item = objectIn(itemsSchema.shape.items)!;
const news = objectIn(newsSchema.shape.news)!;

/** The types in the code that describe content files. Several schemas can share a type. */
const contentTypes: Record<string, z.ZodObject[]> = {
  SiteConfig: [configSchema],
  BasePageConfig: [aboutSchema, ...pages],
  PublicationPageConfig: [publicationPageSchema],
  // A page of type text, card or publication is a section of its own
  SectionConfig: [objectIn(aboutSchema.shape.sections)!, ...pages],
  PaperListOptions: [objectIn(aboutSchema.shape.sections)!, publicationPageSchema],
  BlogPageConfig: [blogPageSchema],
  PostSettings: [postSchema],
  ItemsFile: [itemsSchema, newsSchema],
  ItemConfig: [item, news],
  LinkConfig: [item, news, postSchema].map((schema) => objectIn(schema.shape.links)!),
  CollaboratorsFile: [collaboratorsSchema],
  BadgesFile: [configSchema],
  BadgeConfig: [objectIn(configSchema.shape.badges)!],
};

/** Fields that the code looks up by their name. */
const byName = (field: string) =>
  field.startsWith('config.toml: text.') || ['email', ...socialPresets.map((preset) => preset.field)].some((name) => field === `config.toml: social.${name}`);

/** Fields that people may write although no page shows them. */
const notShown = [
  // A warning says that they belong into about.toml
  'config.toml: sections',
];

/** Functions that read a content file, with the schema of the files whose type is written right there. */
const readers: Record<string, z.ZodObject> = { getPageConfig: aboutSchema };

let checker: ts.TypeChecker;
let sources: ts.SourceFile[];

before(() => {
  const { config } = ts.readConfigFile(path.join(root, 'tsconfig.json'), ts.sys.readFile);
  const { fileNames, options } = ts.parseJsonConfigFileContent(config, ts.sys, root);
  const isSite = (file: string) => /^engine\/site\//.test(path.relative(root, file).split(path.sep).join('/'));
  const program = ts.createProgram(fileNames.filter((file) => isSite(file) || file.endsWith('.d.ts')), options);
  checker = program.getTypeChecker();
  sources = program.getSourceFiles().filter((file) => isSite(file.fileName));
});

function* nodesIn(node: ts.Node): Generator<ts.Node> {
  yield node;
  const children: ts.Node[] = [];
  ts.forEachChild(node, (child) => void children.push(child));
  for (const child of children) yield* nodesIn(child);
}

const placeOf = (node: ts.Node) => {
  const file = node.getSourceFile();
  return `${path.relative(root, file.fileName)}:${file.getLineAndCharacterOfPosition(node.getStart()).line + 1}`;
};

/** The object type behind lists and optional values. */
function objectType(type: ts.Type): ts.Type {
  const inner = checker.getNonNullableType(type);
  const [element] = checker.isArrayType(inner) ? checker.getTypeArguments(inner as ts.TypeReference) : [];
  return element ? objectType(element) : inner;
}

const declarationOf = (type: ts.Type) => type.symbol?.declarations?.find((node) => ts.isInterfaceDeclaration(node) || ts.isTypeLiteralNode(node));

/** Which schema belongs to which type declaration, those inside other types included. */
function matchTypes() {
  const matches = new Map<ts.Node, z.ZodObject[]>();
  const problems: string[] = [];

  const match = (type: ts.Type, schema: z.ZodObject) => {
    const declaration = declarationOf(type);
    const known = (declaration && matches.get(declaration)) ?? [];
    if (!declaration || known.includes(schema)) return;
    matches.set(declaration, [...known, schema]);

    for (const property of checker.getPropertiesOfType(type)) {
      const field = schema.shape[property.name] as z.ZodType | undefined;
      const place = `${placeOf(declaration)} ${property.name}`;
      if (!field) continue;

      const propertyType = objectType(checker.getTypeOfSymbol(property));
      const inner = unwrap(field);
      if (inner instanceof z.ZodEnum && propertyType.isUnion()) {
        const values = propertyType.types.map((option) => (option as ts.StringLiteralType).value).sort();
        if (values.join() !== [...inner.options].sort().join()) problems.push(`${place} allows ${values.join(', ')}`);
      }
      const nested = objectIn(field);
      if (nested) match(propertyType, nested);
    }
  };

  for (const node of sources.flatMap((file) => [...nodesIn(file)])) {
    if (ts.isInterfaceDeclaration(node) && Object.hasOwn(contentTypes, node.name.text)) {
      const type = checker.getTypeAtLocation(node);
      for (const schema of contentTypes[node.name.text]) match(type, schema);
    } else if (ts.isCallExpression(node) && Object.hasOwn(readers, node.expression.getText())) {
      const [type] = node.typeArguments ?? [];
      if (type && ts.isTypeLiteralNode(type)) match(checker.getTypeAtLocation(type), readers[node.expression.getText()]);
    }
  }
  for (const [declaration, schemas] of matches) {
    for (const { name } of checker.getPropertiesOfType(checker.getTypeAtLocation(declaration))) {
      if (!schemas.some((schema) => Object.hasOwn(schema.shape, name))) problems.push(`${placeOf(declaration)} ${name} is not in the schema`);
    }
  }
  return { matches, problems };
}

/** Every place that takes a named property from an object. */
function* readsIn(file: ts.SourceFile): Generator<{ node: ts.Node; from: ts.Type; name: string }> {
  for (const node of nodesIn(file)) {
    if (ts.isPropertyAccessExpression(node)) {
      yield { node, from: checker.getTypeAtLocation(node.expression), name: node.name.text };
    } else if (ts.isElementAccessExpression(node) && ts.isStringLiteral(node.argumentExpression)) {
      yield { node, from: checker.getTypeAtLocation(node.expression), name: node.argumentExpression.text };
    } else if (ts.isBindingElement(node) && ts.isObjectBindingPattern(node.parent)) {
      yield { node, from: checker.getTypeAtLocation(node.parent), name: (node.propertyName ?? node.name).getText() };
    }
  }
}

function keysOf(name: string): string[] {
  for (const node of sources.flatMap((file) => [...nodesIn(file)])) {
    if (ts.isVariableDeclaration(node) && node.name.getText() === name && node.initializer && ts.isObjectLiteralExpression(node.initializer)) {
      return node.initializer.properties.map((property) => property.name!.getText());
    }
  }
  throw new Error(`There is no ${name} in the code`);
}

describe('the schema fits the code', () => {
  test('it has every field that the types of the code name', () => {
    const { matches, problems } = matchTypes();
    assert.deepEqual(problems, []);
    const matched = [...matches.values()].flat();
    for (const [name, schemas] of Object.entries(contentTypes)) assert.ok(schemas.every((schema) => matched.includes(schema)), `the code has no type ${name}`);
  });

  test('it has every field that the code reads, and the code reads every field that it has', () => {
    const { matches } = matchTypes();
    const read = new Map<z.ZodObject, Set<string>>();
    const unknown: string[] = [];

    for (const file of sources) {
      for (const { node, from, name } of readsIn(file)) {
        const declaration = declarationOf(checker.getNonNullableType(from));
        const schemas = (declaration && matches.get(declaration)) ?? [];
        for (const schema of schemas) read.set(schema, (read.get(schema) ?? new Set()).add(name));
        if (schemas.length > 0 && !schemas.some((schema) => Object.hasOwn(schema.shape, name))) unknown.push(`${placeOf(node)} reads ${name}`);
      }
    }
    assert.deepEqual(unknown, []);

    const unread: string[] = [];
    const collect = (schema: z.ZodObject, where: string) => {
      for (const [name, field] of Object.entries(schema.shape)) {
        // The type of a page is read before its schema is clear
        if (!read.get(schema)?.has(name) && !(unwrap(field as z.ZodType) instanceof z.ZodLiteral)) unread.push(where + name);
        const nested = objectIn(field);
        if (nested) collect(nested, `${where}${name}.`);
      }
    };
    collect(configSchema, 'config.toml: ');
    collect(aboutSchema, 'about.toml: ');
    collect(newsSchema, 'news.toml: ');
    collect(cardPageSchema, 'awards.toml: ');
    collect(blogPageSchema, 'blog.toml: ');
    collect(postSchema, 'blog/post.md: ');
    assert.deepEqual(unread.filter((field) => !byName(field)), notShown);
  });

  test('it has every BibTeX field that the parser reads, and no other', () => {
    const parser = sources.find((file) => file.fileName.endsWith('bibtexParser.ts'))!;
    const buttons = sources.find((file) => file.fileName.endsWith('paperButtons.ts'))!;
    const read = [parser, buttons].flatMap((file) => [...nodesIn(file)]).filter(ts.isPropertyAccessExpression)
      .filter((node) => ['tags', 'fields'].includes(node.expression.getText())).map((node) => node.name.text);
    // Buttons look up their field by name
    read.push('url', 'code', 'slides', 'video');
    // In readDate(), which PRISM Builder uses too
    read.push('year', 'month', 'date');

    assert.deepEqual([...new Set(read)].sort(), Object.keys(entrySchema.shape).sort());
  });

  test('it knows the filters of a list that names none', () => {
    const list = readFileSync(new URL('../../engine/site/components/publications/PublicationsList.tsx', import.meta.url), 'utf8');
    const [, usual] = list.match(/DEFAULT_FILTERS[^=]*= \[([^\]]*)\]/)!;
    assert.deepEqual(fieldMeta(publicationPageSchema.shape.filters)?.usual, usual.match(/\w+/g));
  });

  test('it knows the switches that are on without a setting', () => {
    const { footer, theme, i18n } = configSchema.shape;
    const isOn = (block: unknown) => Object.entries(objectIn(block)!.shape).filter(([, field]) => unwrap(field as z.ZodType) instanceof z.ZodBoolean).map(([name, field]) => [name, fieldMeta(field as z.ZodType)?.usual === true]);
    const { persist, switcher } = getRuntimeI18nConfig({ enabled: true });
    assert.deepEqual([isOn(footer), isOn(theme), isOn(i18n)], [[['show_date', true]], [['switcher', getThemeSettings().switcher]], [['enabled', false], ['persist', persist], ['switcher', switcher]]]);
  });

  test('it knows the entry types and LaTeX commands of the parser', () => {
    assert.deepEqual(keysOf('typeMapping').sort(), [...entryTypes].sort());
    assert.deepEqual(keysOf('commandTypes').sort(), [...textCommands].sort());
  });
});
