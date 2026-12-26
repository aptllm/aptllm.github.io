// Run with Node.js, librsvg and ImageMagick. All geometry lives here.
import {writeFileSync} from 'node:fs'
import {execFileSync as run} from 'node:child_process'
import {fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('.', import.meta.url)))
const teal='#00D9B0', navy='#060B1A'
// Slope 12:7. Each main diagonal spans 80 horizontal units with 46 units of clearance.
const main='M0 840 462 48 924 840H844A281 281 0 0 0 332 840H252L525 372 565 440.571 448 641.143A365 365 0 0 1 728 641.143L462 185.143 80 840Z M126 840 462 264 502 332.571 206 840Z M490 0H570L1060 840H980Z M616 0H696L1186 840H1106Z'
// Fewer strokes and a wider gap at small sizes.
const micro='M0 432 198 0H254L452 432H396A126 126 0 0 0 152 432H96L226 148.364 254 209.455 211 303.273A171 171 0 0 1 337 303.273L226 61.091 56 432Z M294 0H350L548 432H492Z'
const type='M0 74 27 4H42L69 74H55L49 58H20L14 74ZM24 47H45L34.5 18Z M76 22H88V29C100 13 126 21 126 48S100 83 88 68V93H76ZM88 48C88 70 113 70 113 48S88 26 88 48Z M139 8H151V22H165V33H151V56Q151 66 165 63V74Q139 80 139 58V33H131V22H139Z M177 4H190V62H222V74H177Z M231 4H244V62H276V74H231Z M285 74V4H301L322 47 343 4H359V74H346V25L327 63H317L298 25V74Z'
const path=(d,c,transform='')=>`<path fill="${c}" fill-rule="evenodd" transform="${transform}" d="${d}"/>`
function svg(name,w,h,body){
 writeFileSync(name+'.svg',`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}"><title>AptLLM</title>${body}</svg>\n`)
}
for(const [suffix,color] of [['',teal],['-white','#fff'],['-black','#000']]){
 svg('mark'+suffix,1186,840,path(main,color))
 svg('micro'+suffix,548,432,path(micro,color))
 svg('wordmark'+suffix,360,96,path(type,color))
 svg('lockup'+suffix,508,96,path(main,color,'translate(0 1) scale(.091)')+path(type,suffix?color:navy,'translate(148 0)'))
}
svg('lockup-dark',508,96,path(main,teal,'translate(0 1) scale(.091)')+path(type,'white','translate(148 0)'))
svg('avatar',800,800,`<rect width="800" height="800" fill="${navy}"/>`+path(micro,teal,'translate(126 166)'))
svg('favicon',548,548,path(micro,teal,'translate(0 58)'))
function png(source,size,file){run('rsvg-convert',['-w',String(size),source+'.svg','-o',file+'.png'])}
png('avatar',800,'avatar')
for(const name of ['mark','micro','wordmark','lockup','lockup-dark'])png(name,2048,name)
for(const size of [16,24,32,48,64,128,512])png('favicon',size,'favicon-'+size)
run('magick',['favicon-16.png','favicon-32.png','favicon-48.png','../favicon.ico'])
