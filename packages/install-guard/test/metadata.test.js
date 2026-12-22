import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
test('release metadata and license',()=>{
 const read=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8')
 const p=JSON.parse(read('package.json'))
 assert.equal(p.name,'@aiddit/install-guard')
 assert.equal(p.version,'0.5.0')
 assert.match(p.description,/npm.*PyPI/i)
 assert.equal(p.author,'AIddit <release@aiddit.pro>')
 assert.match(p.homepage,/^https:\/\/aiddit\.pro\//)
 assert.deepEqual(p.repository,{type:'git',url:'git+https://github.com/code-whiterabbit/aiddit-oss.git',directory:'packages/install-guard'})
 for(const kw of 'supply-chain-security malware ai-agent claude-code codex cursor npm pypi gemini-cli opencode pi'.split(' '))assert.ok(p.keywords.includes(kw),kw)
 assert.equal(p.license,'MIT')
 assert.match(read('LICENSE'),/MIT License[\s\S]*Permission is hereby granted/)
 assert.ok(read('README.md').includes('@aiddit/install-guard@0.5.0'))
})
