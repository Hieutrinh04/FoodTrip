import {mkdir,writeFile} from 'node:fs/promises'
import {spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import path from 'node:path'
import {LANDMARKS,SCENES} from '../src/data/landmarks.js'
import {introStory,narrationScript,stopStory} from '../src/data/walkStories.js'
import {narrationFingerprint} from '../src/lib/narrationFingerprint.js'

const root=fileURLToPath(new URL('../',import.meta.url))
const work=path.join(root,'test-results','walk-narration-build')
await mkdir(work,{recursive:true})
const jobs=[]
for(const landmark of LANDMARKS){
  for(const spot of [null,...SCENES[landmark.id].spots]){
    const chunks=narrationScript(spot?stopStory(landmark.id,spot,'vi'):introStory(landmark),spot?.kind,'vi')
    jobs.push({key:`${landmark.id}:${spot?.id??'intro'}:vi`,name:`${landmark.id}-${spot?.id??'intro'}`,hash:narrationFingerprint(chunks),chunks})
  }
}
const jobFile=path.join(work,'jobs.json')
await writeFile(jobFile,JSON.stringify(jobs,null,2),'utf8')
const result=spawnSync('python',[path.join(root,'scripts','build-walk-narration.py'),jobFile,root],{cwd:root,stdio:'inherit'})
if(result.error)throw result.error
process.exitCode=result.status??1
