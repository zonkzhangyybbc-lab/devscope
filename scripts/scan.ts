import {readdirSync,readFileSync,writeFileSync,mkdirSync,statSync,existsSync} from 'node:fs';
import {resolve,relative,join,basename,dirname} from 'node:path';
import {execFileSync} from 'node:child_process';
import {parseArgs} from 'node:util';
import {analyze,parseReport,compare,type Files,type Requirement,type Log} from '../src/analysis.ts';
import {parseCoverage,quality,qualityMarkdown,type Coverage,type Change} from '../src/quality.ts';
const {values:args}=parseArgs({options:{project:{type:'string'},report:{type:'string'},coverage:{type:'string'},requirements:{type:'string'},logs:{type:'string'},base:{type:'string',default:'HEAD'},out:{type:'string',default:'devscope-report.md'},case:{type:'string',default:'scan-results/project.json'},git:{type:'string',default:'git'}}});
if(!args.project)throw Error('Usage: npm run scan -- --project <directory> [--report <json>] [--coverage <json>] [--requirements <JSON or PRD.md>] [--logs <md>] [--base HEAD]');
const root=resolve(args.project);if(!statSync(root).isDirectory())throw Error('Project must be a directory');
const files:Files={};const source=(name:string)=>/\.[cm]?[jt]sx?$/.test(name)||/(^|\/)(package|tsconfig)\.json$/.test(name);
const walk=(dir:string)=>{for(const e of readdirSync(dir,{withFileTypes:true})){if(['node_modules','.git','dist','coverage','.next','test-results','reports'].includes(e.name))continue;const full=join(dir,e.name);if(e.isDirectory())walk(full);else if(e.isFile()&&source(e.name)&&statSync(full).size<=2_000_000)files[relative(root,full).replace(/\\/g,'/')]=readFileSync(full,'utf8');}};walk(root);
const read=(path:string)=>readFileSync(resolve(root,path),'utf8').replace(/^\uFEFF/,'');const optional=(explicit:string|undefined,fallback:string)=>explicit??(existsSync(join(root,fallback))?fallback:null);
const reportPath=optional(args.report,'reports/unit.json');
const vitestReport=reportPath?JSON.parse(read(reportPath)):null;
if(vitestReport && Array.isArray(vitestReport.testResults)) {
  const prefix=root.replace(/\\/g,'/').replace(/\/$/,'')+'/';
  for(const suite of vitestReport.testResults) {
    if(typeof suite.name!=='string') continue;
    const path=suite.name.replace(/\\/g,'/');
    if(path.toLowerCase().startsWith(prefix.toLowerCase())) suite.name=path.slice(prefix.length);
  }
}
const report=vitestReport?parseReport(vitestReport,`Vitest report: ${reportPath}`):null;
const coveragePath=optional(args.coverage,'coverage/coverage-summary.json');const coverage:Coverage|null=coveragePath?parseCoverage(JSON.parse(read(coveragePath)),coveragePath,root):null;
const requirementPath=optional(args.requirements,existsSync(join(root,'docs/requirements.json'))?'docs/requirements.json':'PRD.md');let requirements:Requirement[]=[];
if(requirementPath){const text=read(requirementPath);if(requirementPath.endsWith('.json')){requirements=JSON.parse(text);if(!Array.isArray(requirements)||!requirements.every(r=>typeof r.id==='string'&&typeof r.title==='string'&&Array.isArray(r.files)&&Array.isArray(r.tests)))throw Error('Invalid requirement mapping JSON');}else{const rows=text.split(/\r?\n/).filter(line=>/^\s*\|.*\|\s*$/.test(line)).map(line=>line.trim().slice(1,-1).split('|').map(x=>x.trim()));for(const row of rows.slice(2)){if(row.length===2&&row.every(Boolean)&&!row.every(x=>/^[:\- ]+$/.test(x)))requirements.push({id:`REQ-${String(requirements.length+1).padStart(3,'0')}`,title:row.join(' — '),files:[],tests:[]});}}}
const logs:Log[]=[];const logPath=optional(args.logs,'DEVELOPMENT_LOG.md');if(logPath)logs.push({time:'Source: '+logPath,text:read(logPath)});
const git=(...params:string[])=>execFileSync(args.git!,['-C',root,...params],{encoding:'utf8',maxBuffer:64*1024*1024,stdio:['ignore','pipe','pipe']});
let baseline:Files|null=null,changes:Change[]|null=null,gitStatus='Git history unavailable';let gitDiff:string|null=null;
try {
  const gitRoot = git('rev-parse','--show-toplevel').trim();
  const base = args.base!;
  git('rev-parse','--verify',base);
  const prefix = relative(gitRoot,root).replace(/\\/g,'/');
  const paths = git('diff','--relative','--name-status','-z','--no-renames',base,'--','.').split('\0').filter(Boolean);
  const gitPaths: Change[] = [];
  for(let i=0;i<paths.length;i+=2){const status=paths[i], path=paths[i+1];if(source(path))gitPaths.push({path,status});}
  for(const path of git('ls-files','--others','--exclude-standard','-z','--','.').split('\0').filter(Boolean))if(source(path)&&path in files)gitPaths.push({path,status:'A'});
  baseline={...files};
  for(const {path,status} of gitPaths){if(status==='A'){delete baseline[path];continue;}const treePath=prefix?`${prefix}/${path}`:path;baseline[path]=git('show',`${base}:${treePath}`);}
  changes=compare(files,baseline);
  gitDiff=git('diff','--relative','--no-ext-diff','--no-renames',base,'--','.');
  for(const row of git('log','-n','50','--format=%H%x1f%aI%x1f%s','--','.').trim().split('\n').filter(Boolean)){const [hash,time,...subject]=row.split('\x1f');logs.push({time,text:`${hash} ${subject.join('\x1f')}`});}
  gitStatus=`Git base ${base}; tracked diff and non-ignored untracked source/config files.`;
} catch(e) { baseline=null; changes=null; gitDiff=null; gitStatus='Git history/diff unavailable: '+(e as Error).message.split('\n')[0]; }

const name=JSON.parse((files['package.json']??'{}').replace(/^\uFEFF/,'')).name??basename(root);const analysis=analyze(files);const q=quality(files,analysis,requirements,report,coverage,changes);
const caseData={name,files,baseline,vitestReport,coverage,requirements,logs,gitStatus,gitDiff,requirementSource:requirementPath};
const summary=`# ${name} — DevScope engineering quality report\n\n${qualityMarkdown(q,coverage)}\n## Evidence\n\n- Project: ${root}\n- Generated: ${new Date().toISOString()}\n- Requirements source: ${requirementPath??'N/A'} (Markdown rows receive derived IDs; associations require explicit evidence.)\n- Git: ${gitStatus}\n- Source files: ${analysis.paths.length}; internal dependencies: ${analysis.links.length}\n- Tests: ${report?`${report.cases.length}, ${report.cases.filter(c=>c.status==='passed').length} passed, ${report.cases.filter(c=>c.status==='failed').length} failed`: 'N/A'} (${reportPath??'no report'})\n\n## Requirements\n${requirements.map(r=>`- ${r.id}: ${r.title}`).join('\n')}\n\n## Source structure\n${analysis.paths.map(p=>`- ${p}: ${analysis.symbols[p].map(s=>s.name).join(', ')}`).join('\n')}\n\n## Tests\n${report?.cases.map(c=>`- ${c.status} ${c.name} (${c.duration??'N/A'} ms) ${c.errors.join(' ')}`).join('\n')??'N/A'}\n\n## Coverage by file\n${coverage?Object.entries(coverage.files).map(([p,c])=>`- ${p}: statements ${c.statements.pct?.toFixed(1)??'N/A'}%; branches ${c.branches.pct?.toFixed(1)??'N/A'}%`).join('\n'):'N/A'}\n\n## Changes\n${changes?.map(c=>`- ${c.status} ${c.path}`).join('\n')??gitStatus}\n\n## Development logs\n${logs.map(l=>`### ${l.time}\n${l.text}`).join('\n\n')}\n`;
for(const [path,content] of [[args.out!,summary],[args.case!,JSON.stringify(caseData,null,2)]]){mkdirSync(dirname(resolve(path)),{recursive:true});writeFileSync(resolve(path),content);}
console.log(JSON.stringify({project:name,sourceFiles:analysis.paths.length,requirements:requirements.length,...q,coverage:coverage?.total??null,gitStatus},null,2));
