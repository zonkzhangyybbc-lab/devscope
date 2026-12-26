import { type Analysis, type Files, type Requirement, type Report, summarize } from './analysis.ts';
export type Metric = { total:number; covered:number; pct:number|null };
export type CoverageEntry = { statements:Metric; branches:Metric };
export type Coverage = { source:string; total:CoverageEntry; files:Record<string,CoverageEntry> };
export type Change = {path:string;status:string};
export function parseCoverage(raw:unknown, source:string, root=''):Coverage {
  if (!raw || typeof raw!=='object' || !('total' in raw)) throw Error('Invalid Istanbul coverage-summary.json');
  const metric=(value:any):Metric=>{if(!value||!Number.isInteger(value.total)||!Number.isInteger(value.covered)||value.total<0||value.covered<0||value.covered>value.total)throw Error('Invalid coverage metric');return {total:value.total,covered:value.covered,pct:value.total?value.covered/value.total*100:null};};
  const entry=(value:any):CoverageEntry=>({statements:metric(value?.statements),branches:metric(value?.branches)});
  const data=raw as Record<string,unknown>;const files:Coverage['files']={};
  const prefix=root.replace(/\\/g,'/').replace(/\/$/,'')+'/';
  for(const [path,value] of Object.entries(data)){if(path==='total')continue;let relative=path.replace(/\\/g,'/');if(root&&relative.toLowerCase().startsWith(prefix.toLowerCase()))relative=relative.slice(prefix.length);files[relative]=entry(value);}
  return {source,total:entry(data.total),files};
}
export function quality(files:Files,analysis:Analysis,requirements:Requirement[],report:Report|null,coverage:Coverage|null,changes:Change[]|null){
  const ids=new Set(report?.cases.map(c=>c.id)??[]);const bound=requirements.filter(r=>r.tests.some(id=>ids.has(id)));
  const risks:{kind:string;item:string;detail:string}[]=requirements.filter(r=>!r.tests.some(id=>ids.has(id))).map(r=>({kind:'REQ',item:r.id,detail:r.title}));
  if(changes)for(const change of changes){if(!analysis.paths.includes(change.path))continue;const matches=Object.entries(coverage?.files??{}).filter(([path])=>path===change.path||path.endsWith('/'+change.path));const entry=matches.length===1?matches[0][1]:null;if(!entry||entry.statements.covered===0)risks.push({kind:'CHANGE',item:change.path,detail:entry?'Zero covered statements':'No matching coverage evidence'});}
  const declared=new Set<string>();try{const pkg=JSON.parse(files['package.json']??'{}');for(const field of ['dependencies','devDependencies','peerDependencies','optionalDependencies'])for(const name of Object.keys(pkg[field]??{}))declared.add(name);}catch{}
  for(const specifier of new Set(analysis.unresolved.map(l=>l.specifier))){const pkg=specifier.startsWith('@')?specifier.split('/').slice(0,2).join('/'):specifier.split('/')[0];risks.push({kind:'IMPORT',item:specifier,detail:specifier.startsWith('.')?'Unresolved relative import':declared.has(pkg)?'Declared external package; not resolved by local AST':specifier.startsWith('node:')?'Node built-in; external to graph':'External or unresolved specifier'});}
  const counts=summarize(report);return {requirementPct:requirements.length?bound.length/requirements.length*100:null,testPct:report&&counts.total?counts.passed/counts.total*100:null,bound:bound.length,risks,changeCount:changes?.length??null};
}
export const pct=(value:number|null|undefined)=>value==null?'N/A':`${value.toFixed(1)}%`;
export function qualityMarkdown(q:ReturnType<typeof quality>,coverage:Coverage|null){return `## Quality overview\n\n| Requirement trace coverage | Test pass rate | Risk items | Changed files |\n|---:|---:|---:|---:|\n| ${pct(q.requirementPct)} | ${pct(q.testPct)} | ${q.risks.length} | ${q.changeCount??'N/A'} |\n\nStatement coverage: **${pct(coverage?.total.statements.pct)}** · Branch coverage: **${pct(coverage?.total.branches.pct)}**\n\n${coverage?`Coverage source: ${coverage.source}`:'No coverage report available.'}\n\n## Quality gates / risks\n\n${q.risks.map(r=>`- [${r.kind}] ${r.item} — ${r.detail}`).join('\n')||'No detected risks in available evidence.'}\n\nRequirement coverage = requirements linked to at least one actual imported test / total requirements. External import risks are review notices, not package installation failures. Change coverage checks file-level evidence, not changed lines. N/A indicates unavailable evidence.\n`;}
