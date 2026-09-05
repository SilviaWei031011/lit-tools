import fs from 'node:fs';
import path from 'node:path';
const lock=JSON.parse(fs.readFileSync('package-lock.json','utf8'));
const inventory=[];const notices=['Third-party license notices for the locked LitTools web dependencies.\nGenerated from installed upstream packages. See THIRD_PARTY_NOTICES.md.'];
for(const [relative,entry] of Object.entries(lock.packages)){
 if(!relative.startsWith('node_modules/'))continue;
 const dir=path.resolve(relative);const name=relative.split('node_modules/').at(-1);
 const metaPath=path.join(dir,'package.json');const meta=fs.existsSync(metaPath)?JSON.parse(fs.readFileSync(metaPath,'utf8')):{};
 inventory.push({name,version:entry.version,license:entry.license||meta.license||'See upstream',developmentOnly:!!entry.dev,repository:meta.repository?.url||meta.repository||null});
 if(!fs.existsSync(dir))continue;
 const files=fs.readdirSync(dir).filter(f=>/^(licen[sc]e|copying|notice)(\.|$|-)/i.test(f)&&fs.statSync(path.join(dir,f)).isFile());
 for(const file of files)notices.push(`\n${'='.repeat(72)}\n${name}@${entry.version} — ${file}\n${'='.repeat(72)}\n${fs.readFileSync(path.join(dir,file),'utf8')}`);
}
fs.mkdirSync('docs',{recursive:true});fs.mkdirSync('public',{recursive:true});fs.mkdirSync('licenses',{recursive:true});
fs.writeFileSync('docs/DEPENDENCIES.json',JSON.stringify(inventory,null,2)+'\n');
if(fs.existsSync('licenses/shadcn-MIT.txt'))notices.push('\nGenerated Shadcn UI source components\n'+fs.readFileSync('licenses/shadcn-MIT.txt','utf8'));
fs.writeFileSync('public/third-party-licenses.txt',notices.join('\n')+'\n');
const shadcn='node_modules/shadcn/LICENSE';
if(fs.existsSync(shadcn))fs.copyFileSync(shadcn,'licenses/shadcn-MIT.txt');
console.log(`Recorded ${inventory.length} locked dependencies; collected ${notices.length-1} notice files.`);
