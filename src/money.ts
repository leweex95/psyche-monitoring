export const money=(v:number|null)=>v===null?"Unavailable":"$"+v.toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:6});
