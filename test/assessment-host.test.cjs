const {test} = require('node:test');
const assert = require('node:assert/strict');
const {createAssessments} = require('../src/assessment/assessment-host.cjs');

test('composer and reviewed task checks cancel independently and discard late replies', async () => {
  const messages = [], checks = [], metrics = [];
  const host = createAssessments({
    webview:{postMessage:message => messages.push(message)},
    log:{info(){},warn:assert.fail}, metrics:{record:(_,row) => metrics.push(row)},
    chat:{entries:[]}, session:{entries:[]}, getChecker:() => undefined,
    tasks:{preview:{attachment:{id:'brief',destinationId:'target'}},valid:() => true},
    handover:{attachment:() => undefined}, codexStore:{records:new Map()},
    assessment:{assess:(_,signal) => new Promise(resolve => checks.push({signal,resolve}))},
  });
  const composer = host.assess({requestId:1,mode:'chat',draft:'Question'});
  const task = host.assess({requestId:2,checkId:'ac32821e-37c9-4b7b-8f24-bb06e7bca6a1',mode:'codex',draft:'Review',attachmentId:'brief'});
  assert.equal(checks[0].signal.aborted,false);
  host.cancelRequest({requestId:1});
  assert.equal(checks[0].signal.aborted,true);
  assert.equal(checks[1].signal.aborted,false);
  for (const check of checks) check.resolve({outcome:'no-suggestion'});
  await Promise.all([composer,task]);
  assert.deepEqual(messages.map(m => [m.requestId,!!m.cancelled]),[[1,true],[2,false]]);
  assert.deepEqual(metrics.map(row => row.checkId),['ac32821e-37c9-4b7b-8f24-bb06e7bca6a1']);
});
