import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
test('release metadata and license',()=>{
 const read=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8')
 const p=JSON.parse(read('package.json'))
 assert.equal(p.name,'@aiddit/x402-guard')
 assert.equal(p.version,'0.2.1')
 assert.match(p.description,/x402.*pay/i)
 assert.equal(p.author,'AIddit <release@aiddit.pro>')
 assert.match(p.homepage,/^https:\/\/aiddit\.pro\//)
 assert.deepEqual(p.repository,{type:'git',url:'git+https://github.com/code-whiterabbit/aiddit-oss.git',directory:'packages/x402-guard'})
 for(const kw of 'x402 x402-guard ai-agent payments phishing sanctions agentic-commerce'.split(' '))assert.ok(p.keywords.includes(kw),kw)
 assert.equal(p.license,'MIT')
 assert.match(read('LICENSE'),/MIT License[\s\S]*Permission is hereby granted/)
 assert.ok(read('README.md').includes('@aiddit/x402-guard@0.2.1'))
})
