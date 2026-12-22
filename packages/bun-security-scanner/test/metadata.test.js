import {test} from 'bun:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
test('release metadata and license',()=>{
 const read=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8')
 const p=JSON.parse(read('package.json'))
 assert.equal(p.name,'@aiddit/bun-security-scanner')
 assert.equal(p.version,'0.1.1')
 assert.match(p.description,/npm.*Bun/i)
 assert.equal(p.author,'AIddit <release@aiddit.pro>')
 assert.match(p.homepage,/^https:\/\/aiddit\.pro\//)
 assert.deepEqual(p.repository,{type:'git',url:'git+https://github.com/code-whiterabbit/aiddit-oss.git',directory:'packages/bun-security-scanner'})
 for(const kw of 'bun security-scanner malware npm supply-chain-security dependencies'.split(' '))assert.ok(p.keywords.includes(kw),kw)
 assert.equal(p.license,'MIT')
 assert.match(read('LICENSE'),/MIT License[\s\S]*Permission is hereby granted/)
 assert.ok(read('README.md').includes('@aiddit/bun-security-scanner@0.1.1'))
})
