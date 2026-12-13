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
    purpose: { type: 'string' },
    work: { type: 'string' },
    effort: { type: 'string' },
    reason: { type: 'string' },
    question: { type: 'string' },
  },
  required: ['kind', 'purpose', 'work', 'effort', 'reason', 'question'],
  additionalProperties: false,
};

async function assessWithOllama(model, input, signal) {
  // Recheck the tag before every draft in case it now points to a cloud model.
  const info = await request('show', signal, { model });
  if (!isLocal(info) || !info.capabilities?.includes('completion')) {
    throw new Error('Choose a local completion model.');
  }
  const response = await request('chat', signal, {
    model,
    stream: false,
    ...(info.capabilities.includes('thinking') && { think: false }),
    format,
    options: { temperature: 0, num_predict: 384 },
    messages: [
      { role: 'system', content: instructions + '\nInclude all six schema fields. Use an empty string for irrelevant fields.' },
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

module.exports = { listLocalModels, assessWithOllama };
