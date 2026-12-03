export type Progress={version:1;unlocked:number;stars:Record<number,number>;best:Record<number,number>;lastLevel:number;sound:boolean;effects:boolean;daily:Record<string,number>};
export const defaults=():Progress=>({version:1,unlocked:1,stars:{},best:{},lastLevel:1,sound:true,effects:true,daily:{}});
export function parseProgress(raw:string|null):Progress{try{const value=JSON.parse(raw??"");if(value?.version===1&&Number.isInteger(value.unlocked))return{...defaults(),...value};}catch{/* recover */}return defaults();}
export const loadProgress=(userId:string)=>typeof window==="undefined"?defaults():parseProgress(localStorage.getItem(`unblock-puzzle:${userId}`));
export function saveProgress(userId:string,value:Progress){try{localStorage.setItem(`unblock-puzzle:${userId}`,JSON.stringify(value));}catch{/* unavailable */}}
