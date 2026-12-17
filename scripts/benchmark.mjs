import { readFile } from 'node:fs/promises';
import { compare, fixtures } from '../src/assessment/benchmark.cjs';
import { assessDraft } from '../media/assessment/assessment.mjs';
import { modelEfforts } from '../src/providers/model-efforts.cjs';

const id = process.argv[2] ?? 'gpt-5.4-mini';
if (!modelEfforts.has(id)) throw Error('Choose a target from src/providers/model-efforts.cjs');
const model = {id,efforts:modelEfforts.get(id),defaultEffort:'medium'};
const rows = await compare(model,{rules:input => assessDraft({...input,model})});
const observations = process.argv[3] ? JSON.parse(await readFile(process.argv[3],'utf8')) : [];
for (const o of observations) {
  if (!fixtures.some(f => f.id === o.id) || typeof o.met !== 'boolean' ||
    !['corrections','switches','repeatedContext','elapsedMs'].every(k => Number.isSafeInteger(o[k]) && o[k] >= 0))
    throw Error('Invalid outcome record');
}
console.log(JSON.stringify({fixtures,rows,observations},null,2));
