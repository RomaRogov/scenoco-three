#!/usr/bin/env node
/** `scenoco check [dir...]`: the types, and every `.tsx` file as a scene, which only declares — `@scenoco/tools`' check. */
import process from 'node:process';
import { run } from '@scenoco/tools/cli';
import { PRESET } from './preset.js';

process.exitCode = await run(process.argv.slice(2), PRESET);
