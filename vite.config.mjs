import {cpSync} from 'node:fs';
import {resolve} from 'node:path';
export default ({command})=>{
 // The static copy follows the resolved outDir, so `vite build --outDir /tmp/x` no longer writes into ./build.
 let out='build';
 return {
  root:'dist',publicDir:false,
  base:command==='serve'?'/belugasLonging/':'/',
  server:{host:'127.0.0.1'},
  build:{outDir:'../build',emptyOutDir:true,copyPublicDir:false,
   lib:{entry:'src/assets.mjs',formats:['es'],fileName:()=> 'src/assets.mjs'}},
  plugins:[{name:'static-game',apply:'build',
   configResolved(config){out=resolve(config.root,config.build.outDir);},
   closeBundle(){
    cpSync('dist',out,{recursive:true,filter:f=>!f.endsWith('assets.mjs')&&!f.endsWith('.DS_Store')&&!f.endsWith('ROADMAP.md')});
   }}]
  };
};
