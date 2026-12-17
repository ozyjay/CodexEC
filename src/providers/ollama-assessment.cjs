const { instructions, parseAdvice } = require('./model-assessment.cjs');

async function request(path, signal, body) {
  const response = await fetch('http://127.0.0.1:11434/api/' + path, {
    signal,
    redirect: 'error',
    ...(body && {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  });
  if (!response.ok) throw new Error('Ollama request failed.');
  return response.json();
}

function isLocal(model) {
  return !model.remote_host && !model.remote_model && !model.details?.remote_host &&
    !model.details?.remote_model && !/^FROM\s+.*:cloud\b|^REMOTE\s/im.test(model.modelfile ?? '');
}

async function listLocalModels() {
  const { models } = await request('tags', AbortSignal.timeout(5000));
  return models.filter(model => isLocal(model) && model.size > 0 &&
    typeof model.name === 'string' && !/[:-]cloud$/i.test(model.name) &&
    (!model.capabilities || model.capabilities.includes('completion'))).map(model => model.name);
}

const format = {
  type: 'object',
  properties: {
    kind: { type: 'string', enum: ['recommend', 'clarify', 'none'] },
    interaction: { type:'string', enum:['discuss','inspect','execute'] },
    factors: { type:'array', items:{type:'string'} },
    purpose: { type: 'string' },
    work: { type: 'string' },
    effort: { type: 'string' },
    reason: { type: 'string' },
    question: { type: 'string' },
  },
  required: ['interaction','factors','kind', 'purpose', 'work', 'effort', 'reason', 'question'],
  additionalProperties: false,
};

async function localInfo(model, signal) {
  // Recheck the tag before sending any text in case it now points to a cloud model.
  if (!model || /[:-]cloud$/i.test(model)) throw Error('Choose a local model.');
  const info = await request('show', signal, { model });
  if (!isLocal(info) || !info.capabilities?.includes('completion')) {
    throw new Error('Choose a local completion model.');
  }
  return info;
}

async function describeLocalModel(model, signal) {
  const info = await localInfo(model, signal);
  const values = info.thinking?.values ?? [];
  const efforts = values.filter(value => typeof value === 'boolean' || (typeof value === 'string' && value));
  return { id: model, name: model, efforts: efforts.some(Boolean) ? efforts : [] };
}

async function briefWithOllama(model, instructions, text, effort, signal) {
  const current = await describeLocalModel(model, signal);
  if (effort !== '' && !current.efforts.includes(effort)) throw new Error('Unsupported thinking level.');
  const response = await request('chat', signal, {
    model, stream: false,
    ...(effort !== '' && { think: effort }),
    messages: [{ role: 'system', content: instructions }, { role: 'user', content: text }],
  });
  const brief = response.message?.content;
  if (!response.done || response.done_reason === 'length' || typeof brief !== 'string' || !brief.trim()) {
    throw new Error('Incomplete Ollama brief.');
  }
  return brief;
}

async function assessWithOllama(model, input, signal) {
  const info = await localInfo(model, signal);
  const response = await request('chat', signal, {
    model,
    stream: false,
    ...(info.capabilities.includes('thinking') && { think: false }),
    format,
    options: { temperature: 0, num_predict: 384 },
    messages: [
      { role: 'system', content: instructions + '\nInclude all schema fields. Use empty strings or arrays for irrelevant fields.' },
      { role: 'user', content: JSON.stringify(input) },
    ],
  });
  if (response.done !== true || response.done_reason === 'length' || typeof response.message?.content !== 'string') {
    throw new Error('Incomplete Ollama response.');
  }
  return {
    ...parseAdvice(response.message.content, input.allowedEfforts),
    requestedModel: { id: model, name: model },
    responseModel: response.model || model,
    contextTurns: input.history.length,
    ...(input.handover && { contextSource: input.handover.source }),
  };
}

module.exports = { localInfo, listLocalModels, describeLocalModel, briefWithOllama, assessWithOllama };
