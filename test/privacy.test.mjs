import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createAnalyzer } from '../dist/analyzer.js';
import { maskSecrets, tail } from '../dist/clean.js';
import { writePrivate } from '../dist/private.js';
import { readClaudeCode } from '../dist/sources/claude-code.js';

function fixture(t) {
  const root = fs.mkdtempSync(path.resolve('node_modules/retro-test-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const state = path.join(root,'state');
  const env = { HOME: root, USERPROFILE: root, PATH: root + path.delimiter + path.dirname(process.execPath) + path.delimiter + process.env.PATH, HODMAN_RETRO_HOME: state };
  const cli = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
  const run = (...args) => spawnSync(process.execPath,[cli,...args],{env,cwd:root,encoding:'utf8',timeout:15000});
  const mock = (name,body) => fs.writeFileSync(path.join(root,name),`#!/usr/bin/env node\n${body}`,{mode:0o700});
  return {root,state,run,mock,env,cli};
}

test('mask before truncating replies, including multi-line keys and connection strings', () => {
  const sample = ['"api_key": "MASKME value"','postgres://user:MASKME@localhost/db','Authorization: Bearer MASKME123','PG_PASSWORD=MASKME', '-----BEGIN PRIVATE KEY-----\nMASKME\n-----END PRIVATE KEY-----'].join('\n');
  assert.ok(!maskSecrets(sample).includes('MASKME'));
  assert.ok(!tail(sample, 45).includes('MASKME'));
});

test('no implicit upload, arbitrary agent executable or implicit third party API key', (t) => {
  const {run} = fixture(t);
  for (const args of [[],['-y'],['--analyzer','claude'],['--analyzer','claude','--yes','--limit','0'],['chat','--with','other','--yes'],['scan','--no-hodman','--sources','hodman']]) assert.equal(run(...args).status,1);
  for (const baseUrl of ['http://example.org','https://example.org','https://user@example.org']) assert.throws(()=>createAnalyzer({kind:'openai',baseUrl}));
});

test('scan auto-detects a signed-in CLI; Hodman only counts explicit human, non-native turns and never caches threads', {skip:process.platform==='win32'}, (t) => {
  const {root,state,mock,run} = fixture(t);
  mock('hodman',`const fs=require('node:fs');fs.appendFileSync('calls',process.argv[2]+' '+process.argv[3]+'\\n');
  const items=[{createdByType:'human',createdByUserId:'me'},{createdByType:'human',createdByUserId:'other'},{createdByType:'human'},{createdByType:'project',createdByUserId:'me'},{},{createdByType:'human',createdByUserId:'me',model:'claude-native:opus'}].map(x=>({...x,role:'user',textContent:'sample request'}));
  const tasks=[{projectId:'p',userId:'me'},{projectId:'p',userId:'other'},{projectId:'p'},{projectId:'other',userId:'me'}].map(x=>({...x,uuid:'demo'}));
  console.log(JSON.stringify({auth:{authenticated:true,user:{uuid:'me'},projectId:'p'},project:{uuid:'p',ownerUserId:'me',visibility:'personal'},thread:{result:items},task:{result:tasks}}[process.argv[2]]))`);
  assert.equal(run('scan','--no-hodman').status,0);
  assert.equal(run('scan','--sources','codex').status,0);
  assert.ok(!fs.existsSync(path.join(root,'calls')));
  const r=run('scan');
  assert.equal(r.status,0,r.stderr); assert.match(r.stdout,/Hodman\s+1 messages/);
  assert.equal(fs.readFileSync(path.join(root,'calls'),'utf8'),'auth status\nproject show\ntask list\nthread messages\n');
  assert.ok(!fs.existsSync(state));
  assert.match(run('scan','--sources','hodman').stdout,/Hodman\s+1 messages/);
  assert.match(run('scan','--hodman').stdout,/Hodman\s+1 messages/);
});

test('admin access does not enumerate projects or read unverified work by default', {skip:process.platform==='win32'}, (t) => {
  const {root,mock,run}=fixture(t);
  const project='11111111-1111-1111-1111-111111111111';
  for (const current of [{visibility:'tenant'}, {visibility:'personal',ownerUserId:'other'}, {}]) {
    mock('hodman',`const cmd=process.argv.slice(2,4).join(' ');require('node:fs').appendFileSync('calls',cmd+';');
    console.log(JSON.stringify({'auth status':{authenticated:true,isAdmin:true,user:{uuid:'me'},projectId:'${project}'},'project show':{uuid:'${project}',...${JSON.stringify(current)}},'task list':{result:[]}}[cmd]))`);
    fs.writeFileSync(path.join(root,'calls'),'');
    const scan = run('scan');
    assert.equal(scan.status,0);
    assert.doesNotMatch(scan.stderr + scan.stdout, /skipped project|verified personal ownership|--hodman-project/);
    assert.equal(fs.readFileSync(path.join(root,'calls'),'utf8'),'auth status;project show;');
  }
  assert.equal(run('scan','--hodman-project',project).status,0);
  assert.ok(fs.readFileSync(path.join(root,'calls'),'utf8').endsWith('project show;task list;'));
});

test('signed-out CLI stops at auth status', {skip:process.platform==='win32'}, (t) => {
  const {root,mock,run}=fixture(t);
  mock('hodman',`require('node:fs').appendFileSync('calls',process.argv.slice(2).join(' '));console.log('{"authenticated":false}')`);
  assert.equal(run('scan').status,0);
  assert.equal(fs.readFileSync(path.join(root,'calls'),'utf8'),'auth status');
});

test('first reply assigns Claude model to current request, not the next one', (t) => {
  const {root}=fixture(t);
  const rows=['one','two'].flatMap(model=>[{type:'user',message:{content:'request'}},{type:'assistant',message:{content:'ok',model}}]);
  fs.writeFileSync(path.join(root,'a.jsonl'),rows.map(x=>JSON.stringify(x)).join('\n'));
  assert.deepEqual(readClaudeCode(root).map(x=>x.model),['one','two']);
});

test('reports exclude prompts by default; opt-ins and file permissions work', {skip:process.platform==='win32'}, (t) => {
  const {root,state,mock,run}=fixture(t);
  const marker='private-example-should-not-be-in-report';
  fs.writeFileSync(path.join(root,'chats.json'),JSON.stringify([{uuid:'x',chat_messages:[{sender:'human',text:marker,created_at:new Date().toISOString()}]}]));
  mock('claude',`const input=require('node:fs').readFileSync(0,'utf8');
  const structured_output=input.startsWith('Classify')?{items:[{id:'i0',role:'new_task',type:'review',topic:'topic'}]}:{};
  console.log(JSON.stringify({structured_output}));`);
  const args=['--analyzer','claude','--yes','--import','chats.json','--sources','claude-ai','--no-video','--no-open','--out','result.html'];
  const r=run(...args);assert.equal(r.status,0,r.stderr);
  const out=path.join(root,'result.html');
  for(const file of [out,path.join(state,'retro.db')]) {
    assert.equal(fs.statSync(file).mode & 0o777,0o600);
    assert.ok(!fs.readFileSync(file).includes(marker));
  }
  assert.equal(fs.statSync(state).mode & 0o777,0o700);
  assert.ok(!fs.existsSync(path.join(state,'chat')));
  assert.match(fs.readFileSync(out,'utf8'),/Content-Security-Policy/);
  const next=run(...args,'--examples','--save-chat');assert.equal(next.status,0,next.stderr);
  assert.ok(fs.readFileSync(out).includes(marker));
  assert.ok(fs.readFileSync(path.join(state,'chat','requests.jsonl')).includes(marker));
});

for (const [choice, classifier, writer] of [['1','haiku','opus'], ['2','gpt-6-luna','gpt-6.3-astra']]) {
  test(`wizard: ${classifier} sees excerpts, ${writer} sees only stats; cached labels skip classification`, {skip:process.platform==='win32'}, (t) => {
    const {root, mock, env, cli} = fixture(t);
    fs.writeFileSync(path.join(root,'chats.json'), JSON.stringify([{uuid:'x', chat_messages:[
      {sender:'human',text:'private-message-marker',created_at:new Date().toISOString()},
    ]}]));
    fs.mkdirSync(path.join(root,'.codex'));
    fs.writeFileSync(path.join(root,'.codex','models_cache.json'), JSON.stringify({models:[{slug:'gpt-6-luna'},{slug:'gpt-6.3-astra'}]}));
    fs.writeFileSync(path.join(root,'wizard.mjs'), `
      import readline from 'node:readline/promises';
      Object.defineProperty(process.stdin, 'isTTY', {value:true});
      const answers = ['', '', '${choice}', 'y', 'n'];
      readline.createInterface = () => ({question:async () => answers.shift(), close(){}});
      globalThis.fetch = async () => ({ok:false});
    `);
    const provider = `
      const fs = require('node:fs');
      const args = process.argv.slice(2);
      const codex = args[0] === 'exec';
      const model = args[args.indexOf(codex ? '-m' : '--model') + 1];
      const input = fs.readFileSync(0, 'utf8');
      fs.appendFileSync(process.env.HOME + '/calls', JSON.stringify({model,input}) + '\\n');
      if (model === fs.readFileSync(process.env.HOME + '/deny','utf8')) process.exit(1);
      const result = input.includes('Classify these ') ? {items:[{id:'i0',role:'new_task',type:'review',topic:'private-topic-marker'}]}
        : input.includes('taskCharacter') ? {archetype:'Test recap'} : {ok:true};
      if (codex) fs.writeFileSync(args[args.indexOf('-o')+1], JSON.stringify(result));
      else console.log(JSON.stringify({structured_output:result}));
    `;
    mock('claude', provider);
    mock('codex', provider);
    const runWizard = (deny = '') => {
      const log = path.join(root,'calls');
      fs.writeFileSync(log, '');
      fs.writeFileSync(path.join(root,'deny'), deny);
      const r = spawnSync(process.execPath, ['--import','./wizard.mjs',cli,'--import','chats.json','--sources','claude-ai','--period','all','--no-open','--out','report.html'],
        {cwd:root, env, encoding:'utf8', timeout:15000});
      assert.equal(r.status, deny ? 1 : 0, r.stderr + r.stdout);
      assert.match(r.stdout, /1\. Claude — Haiku \+ Opus/);
      assert.match(r.stdout, /2\. Codex — Luna \+ Astra/);
      if (!deny) assert.match(r.stdout, /Test recap/);
      return fs.readFileSync(log,'utf8').trim().split('\n').map(JSON.parse);
    };
    const denied = runWizard(writer);
    assert.deepEqual(denied.map(c => c.model), [classifier,writer]);
    assert.doesNotMatch(JSON.stringify(denied), /private-message-marker/);
    const cold = runWizard();
    assert.deepEqual(cold.map(c => c.model), [classifier,writer,classifier,writer]);
    assert.match(cold[2].input, /private-message-marker/);
    assert.match(cold[3].input, /taskCharacter/);
    assert.doesNotMatch(cold[3].input, /private-(message|topic)-marker/);
    const warm = runWizard();
    assert.deepEqual(warm.map(c => c.model), [writer,writer]);
    assert.doesNotMatch(JSON.stringify(warm), /private-(message|topic)-marker/);
  });
}

test('existing symlink cannot redirect report writes', {skip:process.platform==='win32'}, (t) => {
  const {root}=fixture(t);const link=path.join(root,'report');const file=path.join(root,'data');
  fs.writeFileSync(file,'original');fs.symlinkSync(file,link);writePrivate(link,'replacement');
  assert.equal(fs.readFileSync(file,'utf8'),'original');
});
